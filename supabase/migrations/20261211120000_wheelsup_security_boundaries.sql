-- Remove API-role grants on functions that are only used by triggers.
revoke all on function
  public.update_updated_at_column(),
  public.validate_exam_result(),
  public.validate_lesson_resources(),
  app_private.handle_new_user(),
  app_private.record_payment_change(),
  app_private.guard_reserved_resource(),
  app_private.validate_contact(),
  app_private.validate_birth_date(),
  app_private.validate_payment_dates(),
  app_private.validate_enrollment_license(),
  app_private.confirm_practical_booking(),
  app_private.guard_vehicle_eligibility(),
  app_private.guard_training_permit()
from public, anon, authenticated, service_role;

-- Account for explicit grants on Supabase projects with permissive default ACLs.
revoke all on function public.convert_enrollment(uuid) from anon;
revoke all on function public.dashboard_summary(), public.analytics_report(date, date) from anon;

revoke all on table
  public.profiles, public.user_roles, public.students, public.instructors,
  public.vehicles, public.lessons, public.exams, public.payments, public.expenses,
  public.leads, public.school_settings, public.payment_directory, public.reminder_deliveries
from public, anon;

create table app_private.expense_history (
  id bigint generated always as identity primary key,
  expense_id uuid not null,
  changed_by uuid,
  changed_at timestamptz not null default now(),
  operation text not null check (operation in ('INSERT', 'UPDATE', 'DELETE')),
  previous jsonb,
  current jsonb
);
alter table app_private.expense_history enable row level security;
revoke all on app_private.expense_history from public, anon, authenticated, service_role;
create index expense_history_expense_idx on app_private.expense_history (expense_id, changed_at desc);

create function app_private.record_expense_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app_private.expense_history (expense_id, changed_by, operation, previous, current)
  values (
    coalesce(new.id, old.id), auth.uid(), tg_op,
    case when tg_op <> 'INSERT' then to_jsonb(old) - 'notes' - 'description' else null end,
    case when tg_op <> 'DELETE' then to_jsonb(new) - 'notes' - 'description' else null end
  );
  return null;
end;
$$;
revoke all on function app_private.record_expense_change() from public, anon, authenticated, service_role;
create trigger record_expense_change after insert or update or delete on public.expenses
for each row execute function app_private.record_expense_change();

-- A claimed delivery can become stale while other deliveries are processed.
create function public.reminder_is_current(p_delivery_id uuid, p_attempt integer, p_recipient text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1
    from public.reminder_deliveries d
    join public.students s on s.id = d.student_id
    cross join (
      select notification_preferences from public.school_settings order by id limit 1
    ) cfg
    where d.id = p_delivery_id and d.attempts = p_attempt and d.status = 'sending'
      and d.next_attempt_at > now() and btrim(s.email) = p_recipient
      and (
        (d.kind = 'lesson' and cfg.notification_preferences -> 'emailLessonReminder' = 'true'::jsonb
          and exists (
            select 1 from public.lessons l
            where l.id = d.event_id and l.student_id = d.student_id and l.status = 'scheduled'
              and (l.scheduled_date + l.start_time) at time zone 'Africa/Tunis' = d.event_at
          ))
        or
        (d.kind = 'exam' and cfg.notification_preferences -> 'emailExamReminder' = 'true'::jsonb
          and exists (
            select 1 from public.exams e
            where e.id = d.event_id and e.student_id = d.student_id and coalesce(e.result, 'pending') = 'pending'
              and (e.exam_date + coalesce(e.exam_time, time '09:00')) at time zone 'Africa/Tunis' = d.event_at
          ))
      )
  );
$$;
revoke all on function public.reminder_is_current(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.reminder_is_current(uuid, integer, text) to service_role;
