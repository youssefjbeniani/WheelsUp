create schema if not exists app_private;
revoke all on schema app_private from public;

alter table public.payments add column refunded_on date;
alter table public.payments add constraint payments_finite_amount check (amount <> 'NaN'::numeric) not valid;
drop policy "Admins can manage payments" on public.payments;
create policy "Admins can update payments" on public.payments for update to authenticated
  using (public.has_role((select auth.uid()), 'admin')) with check (public.has_role((select auth.uid()), 'admin'));

create table app_private.payment_history (
  id bigint generated always as identity primary key,
  payment_id uuid not null references public.payments(id),
  changed_by uuid,
  changed_at timestamptz not null default now(),
  previous jsonb,
  current jsonb not null
);
alter table app_private.payment_history enable row level security;
create index payment_history_payment_idx on app_private.payment_history (payment_id, changed_at desc);
create function app_private.record_payment_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into app_private.payment_history (payment_id, changed_by, previous, current)
  values (
    new.id, auth.uid(),
    case when tg_op = 'UPDATE' then to_jsonb(old) else null end,
    to_jsonb(new)
  );
  return new;
end;
$$;
create trigger record_payment_change after insert or update on public.payments
for each row execute function app_private.record_payment_change();

create table app_private.assistant_rate (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  request_count integer not null
);
alter table app_private.assistant_rate enable row level security;
create function public.allow_assistant_request() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  requests integer;
begin
  if caller is null or not public.is_staff(caller) then return false; end if;
  insert into app_private.assistant_rate as rate (user_id, window_start, request_count)
  values (caller, date_trunc('minute', now()), 1)
  on conflict (user_id) do update set
    request_count = case when rate.window_start = excluded.window_start then least(rate.request_count + 1, 11) else 1 end,
    window_start = excluded.window_start
  returning request_count into requests;
  return requests <= 10;
end;
$$;
revoke all on function public.allow_assistant_request() from public, anon;
grant execute on function public.allow_assistant_request() to authenticated;

create or replace function public.validate_lesson_resources() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  daily_limit integer;
begin
  if new.status = 'scheduled' then
    if not exists (select 1 from public.students where id = new.student_id and status = 'active' for share) then
      raise exception 'Sélectionnez un élève actif.' using errcode = '23514';
    end if;
    if new.instructor_id is not null and not exists (
      select 1 from public.instructors where id = new.instructor_id and status = 'active' for share
    ) then
      raise exception 'Sélectionnez un moniteur actif.' using errcode = '23514';
    end if;
    if new.vehicle_id is not null and not exists (
      select 1 from public.vehicles where id = new.vehicle_id and status in ('available', 'in_use') for share
    ) then
      raise exception 'Sélectionnez un véhicule disponible.' using errcode = '23514';
    end if;

    if tg_op = 'INSERT' or old.status is distinct from 'scheduled' or new.scheduled_date <> old.scheduled_date then
      perform pg_advisory_xact_lock(214618, new.scheduled_date - date '2000-01-01');
      select max_lessons_per_day into daily_limit from public.school_settings order by id limit 1;
      if (select count(*) from public.lessons where scheduled_date = new.scheduled_date and status in ('scheduled', 'completed', 'no_show') and id <> new.id) >= daily_limit then
        raise exception 'La limite quotidienne de leçons est atteinte.' using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.validate_lesson_resources() from public, anon, authenticated;

create function app_private.guard_reserved_resource() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is not distinct from old.status then return new; end if;
  if (tg_table_name = 'vehicles' and new.status in ('available', 'in_use')) or
     (tg_table_name <> 'vehicles' and new.status = 'active') then return new; end if;

  if exists (
    select 1 from public.lessons
    where status = 'scheduled'
      and scheduled_date + end_time > (now() at time zone 'Africa/Tunis')
      and case tg_table_name
        when 'students' then student_id = new.id
        when 'instructors' then instructor_id = new.id
        when 'vehicles' then vehicle_id = new.id
      end
  ) then
    raise exception 'Réaffectez ou annulez les leçons à venir avant de modifier ce statut.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger guard_reserved_student before update of status on public.students for each row execute function app_private.guard_reserved_resource();
create trigger guard_reserved_instructor before update of status on public.instructors for each row execute function app_private.guard_reserved_resource();
create trigger guard_reserved_vehicle before update of status on public.vehicles for each row execute function app_private.guard_reserved_resource();

create function app_private.validate_contact() returns trigger
language plpgsql set search_path = '' as $$
begin
  if char_length(btrim(new.first_name)) not between 1 and 100 or char_length(btrim(new.last_name)) not between 1 and 100
    or new.phone !~ '^[+]?[0-9 ().-]{8,25}$'
    or regexp_replace(new.phone, '[ ().-]', '', 'g') !~ '^[+]?[0-9]{8,15}$'
    or (new.email is not null and (char_length(new.email) > 254 or new.email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'))
  then
    raise exception 'Vérifiez le nom, le téléphone et l’adresse email.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger validate_student_contact before insert or update of first_name, last_name, phone, email on public.students for each row execute function app_private.validate_contact();
create trigger validate_instructor_contact before insert or update of first_name, last_name, phone, email on public.instructors for each row execute function app_private.validate_contact();
create function app_private.validate_birth_date() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.date_of_birth >= (now() at time zone 'Africa/Tunis')::date then
    raise exception 'La date de naissance doit être passée.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger validate_student_birth_date before insert or update of date_of_birth on public.students for each row execute function app_private.validate_birth_date();
