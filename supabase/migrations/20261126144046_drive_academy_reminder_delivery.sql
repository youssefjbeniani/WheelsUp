create table public.reminder_deliveries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('lesson', 'exam')),
  event_id uuid not null,
  student_id uuid not null references public.students(id) on delete cascade,
  event_at timestamptz not null,
  status text not null check (status in ('sending', 'sent', 'failed')),
  attempts integer not null default 1 check (attempts between 1 and 3),
  next_attempt_at timestamptz,
  error_code text,
  updated_at timestamptz not null default now(),
  unique (kind, event_id, event_at, student_id)
);

alter table public.reminder_deliveries enable row level security;
revoke all on public.reminder_deliveries from public, anon, authenticated;
grant select on public.reminder_deliveries to authenticated;
grant select, insert, update on public.reminder_deliveries to service_role;
create policy "Admins can view reminder activity" on public.reminder_deliveries
  for select to authenticated using ((select app_private.has_role(auth.uid(), 'admin')));

create index reminder_deliveries_recent_idx on public.reminder_deliveries (updated_at desc);
create index reminder_deliveries_student_idx on public.reminder_deliveries (student_id);
create index reminder_deliveries_retry_idx on public.reminder_deliveries (next_attempt_at)
  where next_attempt_at is not null;
create index lessons_reminder_date_idx on public.lessons (scheduled_date) where status = 'scheduled';
create index exams_reminder_date_idx on public.exams (exam_date) where result = 'pending' or result is null;

create function public.claim_school_reminders()
returns table (
  delivery_id uuid, attempt integer, kind text, recipient text, event_at timestamptz,
  has_time boolean, school_name text, location text
)
language sql volatile security invoker set search_path = '' as $$
  with settings as (
    select notification_preferences, coalesce(nullif(btrim(school_settings.school_name), ''), 'WheelsUp') as school_name
    from public.school_settings order by id limit 1
  ), upcoming as (
    select 'lesson'::text as kind, l.id as event_id, l.student_id,
      ((l.scheduled_date + l.start_time) at time zone 'Africa/Tunis') as event_at,
      interval '24 hours' as notice, true as has_time, btrim(s.email) as recipient,
      cfg.school_name, null::text as location
    from settings cfg
    join public.lessons l on l.status = 'scheduled'
    join public.students s on s.id = l.student_id
    where cfg.notification_preferences -> 'emailLessonReminder' = 'true'::jsonb
      and l.scheduled_date between (now() at time zone 'Africa/Tunis')::date
        and (now() at time zone 'Africa/Tunis')::date + 1
      and nullif(btrim(s.email), '') is not null
    union all
    select 'exam', e.id, e.student_id,
      ((e.exam_date + coalesce(e.exam_time, time '09:00')) at time zone 'Africa/Tunis'),
      interval '48 hours', e.exam_time is not null, btrim(s.email), cfg.school_name, e.location
    from settings cfg
    join public.exams e on (e.result = 'pending' or e.result is null)
    join public.students s on s.id = e.student_id
    where cfg.notification_preferences -> 'emailExamReminder' = 'true'::jsonb
      and e.exam_date between (now() at time zone 'Africa/Tunis')::date + 1
        and (now() at time zone 'Africa/Tunis')::date + 2
      and nullif(btrim(s.email), '') is not null
  ), expired as (
    update public.reminder_deliveries d
    set status = 'failed', error_code = coalesce(d.error_code, 'unconfirmed'), next_attempt_at = null, updated_at = now()
    where d.next_attempt_at <= now()
      and (d.attempts >= 3 or d.event_at - case d.kind
        when 'exam' then interval '44 hours' else interval '20 hours' end < now())
  ), candidates as (
    select upcoming.*
    from upcoming
    left join public.reminder_deliveries d using (kind, event_id, event_at, student_id)
    where upcoming.event_at between now() + upcoming.notice - interval '4 hours' and now() + upcoming.notice
      and (d.id is null or (d.status in ('sending', 'failed') and d.attempts < 3 and d.next_attempt_at <= now()))
    order by upcoming.event_at - upcoming.notice, upcoming.event_id
    limit 10
  ), claimed as (
    insert into public.reminder_deliveries as existing (kind, event_id, event_at, student_id, status, next_attempt_at)
    select c.kind, c.event_id, c.event_at, c.student_id, 'sending', now() + interval '5 minutes'
    from candidates c
    on conflict (kind, event_id, event_at, student_id) do update
    set status = 'sending', attempts = existing.attempts + 1, updated_at = now(),
      next_attempt_at = now() + interval '5 minutes', error_code = null
    where existing.status in ('sending', 'failed') and existing.attempts < 3 and existing.next_attempt_at <= now()
    returning existing.id, existing.attempts, existing.kind, existing.event_id, existing.event_at, existing.student_id
  )
  select d.id, d.attempts, c.kind, c.recipient, c.event_at, c.has_time, c.school_name, c.location
  from claimed d join candidates c using (kind, event_id, event_at, student_id);
$$;

revoke all on function public.claim_school_reminders() from public, anon, authenticated;
grant execute on function public.claim_school_reminders() to service_role;
