-- The application is single-school. Provision a separate project for each school.
create extension if not exists btree_gist with schema extensions;

drop policy "Staff can view expenses" on public.expenses;
drop policy "Staff can manage lessons" on public.lessons;
drop policy "Staff can manage exams" on public.exams;
create policy "Staff can add lessons" on public.lessons for insert to authenticated with check (public.is_staff((select auth.uid())));
create policy "Staff can change lessons" on public.lessons for update to authenticated using (public.is_staff((select auth.uid()))) with check (public.is_staff((select auth.uid())));
create policy "Admins can delete lessons" on public.lessons for delete to authenticated using (public.has_role((select auth.uid()), 'admin'));
create policy "Staff can add exams" on public.exams for insert to authenticated with check (public.is_staff((select auth.uid())));
create policy "Staff can change exams" on public.exams for update to authenticated using (public.is_staff((select auth.uid()))) with check (public.is_staff((select auth.uid())));
create policy "Admins can delete exams" on public.exams for delete to authenticated using (public.has_role((select auth.uid()), 'admin'));

alter table public.lessons
  drop constraint lessons_student_id_fkey,
  drop constraint lessons_instructor_id_fkey,
  drop constraint lessons_vehicle_id_fkey,
  add foreign key (student_id) references public.students(id) on delete restrict,
  add foreign key (instructor_id) references public.instructors(id) on delete restrict,
  add foreign key (vehicle_id) references public.vehicles(id) on delete restrict,
  add constraint lesson_time_order check (start_time < end_time) not valid,
  add constraint practical_resources check (
    status is distinct from 'scheduled' or lesson_type not in ('practical', 'exam_prep')
    or (instructor_id is not null and vehicle_id is not null)
  ) not valid;

-- Half-open intervals allow back-to-back bookings. Exclusion constraints also
-- prevent two concurrent requests from reserving the same resource.
set local search_path = public, extensions;
alter table public.lessons
  add constraint lesson_student_overlap exclude using gist (
    student_id with =, tsrange(scheduled_date + start_time, scheduled_date + end_time, '[)') with &&
  ) where (status = 'scheduled' and end_time > start_time),
  add constraint lesson_instructor_overlap exclude using gist (
    instructor_id with =, tsrange(scheduled_date + start_time, scheduled_date + end_time, '[)') with &&
  ) where (status = 'scheduled' and end_time > start_time),
  add constraint lesson_vehicle_overlap exclude using gist (
    vehicle_id with =, tsrange(scheduled_date + start_time, scheduled_date + end_time, '[)') with &&
  ) where (status = 'scheduled' and end_time > start_time);

create function public.validate_lesson_resources() returns trigger language plpgsql set search_path = '' as $$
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
  end if;
  return new;
end;
$$;
create trigger validate_lesson_resources before insert or update of student_id, instructor_id, vehicle_id, status, scheduled_date, start_time, end_time
on public.lessons for each row execute function public.validate_lesson_resources();

alter table public.exams
  drop constraint exams_student_id_fkey,
  add foreign key (student_id) references public.students(id) on delete restrict,
  add constraint exam_attempt_positive check (attempt_number > 0) not valid,
  add constraint exam_score_result check (score is null or result in ('pass', 'fail')) not valid,
  add constraint unique_exam_attempt unique (student_id, exam_type, attempt_number);

create function public.validate_exam_result() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.result in ('pass', 'fail', 'absent') and
    (new.exam_date + coalesce(new.exam_time, time '00:00')) > (now() at time zone 'Africa/Tunis')
  then
    raise exception 'Le résultat peut être saisi après le début de l’examen.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger validate_exam_result before insert or update of exam_date, exam_time, result
on public.exams for each row execute function public.validate_exam_result();

alter table public.payments
  drop constraint payments_student_id_fkey,
  add foreign key (student_id) references public.students(id) on delete restrict,
  add constraint payments_positive_amount check (amount > 0) not valid,
  add column due_on date,
  add column paid_on date;
update public.payments set due_on = payment_date where status = 'pending' and amount > 0;
update public.payments set paid_on = payment_date where status = 'completed' and amount > 0;
create unique index payment_receipt_unique on public.payments (lower(btrim(receipt_number)))
where nullif(btrim(receipt_number), '') is not null;
alter table public.expenses add constraint expenses_positive_amount check (
  amount > 0 and amount <= 9999999.999 and amount = round(amount, 3)
) not valid;

alter table public.school_settings
  add column lesson_duration_minutes integer not null default 60 check (lesson_duration_minutes between 15 and 240),
  add column max_lessons_per_day integer not null default 8 check (max_lessons_per_day between 1 and 100),
  add column pricing jsonb not null default '{}'::jsonb check (jsonb_typeof(pricing) = 'object'),
  add column notification_preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(notification_preferences) = 'object');

create function public.school_contact()
returns table(school_name text, address text, phone text, email text)
language sql stable security definer set search_path = '' as $$
  select school_name, address, phone, email from public.school_settings order by id limit 1;
$$;
revoke all on function public.school_contact() from public;
grant execute on function public.school_contact() to anon, authenticated;

drop policy "Anyone can submit leads" on public.leads;
create index leads_created_idx on public.leads (created_at desc);
create index leads_phone_created_idx on public.leads (phone, created_at desc);
alter table public.leads add column student_id uuid references public.students(id) on delete restrict;

create function public.submit_enrollment(
  p_first_name text, p_last_name text, p_phone text, p_email text, p_license_type text, p_message text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  normalized_phone text := regexp_replace(btrim(p_phone), '[ ().-]', '', 'g');
  normalized_email text := nullif(btrim(p_email), '');
begin
  if coalesce(char_length(btrim(p_first_name)), 0) not between 1 and 100
    or coalesce(char_length(btrim(p_last_name)), 0) not between 1 and 100
    or coalesce(p_phone, '') !~ '^[+]?[0-9 ().-]{8,25}$'
    or normalized_phone !~ '^[+]?[0-9]{8,15}$'
    or (normalized_email is not null and (
      char_length(normalized_email) > 254 or normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    ))
    or coalesce(p_license_type, '') not in ('A', 'B', 'C', 'D')
    or coalesce(char_length(btrim(p_message)), 0) > 1000
  then
    raise exception 'Vérifiez les coordonnées de votre demande.' using errcode = '22023';
  end if;
  if normalized_phone ~ '^[0-9]{8}$' then normalized_phone := '+216' || normalized_phone; end if;
  if normalized_phone ~ '^216[0-9]{8}$' then normalized_phone := '+' || normalized_phone; end if;
  -- Serialize public submissions so the limits also hold across simultaneous requests.
  perform pg_advisory_xact_lock(214617, 1);
  if (select count(*) from public.leads where created_at >= now() - interval '1 minute') >= 20
    or exists(select 1 from public.leads where phone = normalized_phone and created_at >= now() - interval '1 minute')
  then
    raise exception 'Patientez une minute avant de renvoyer votre demande.' using errcode = 'P0001';
  end if;
  insert into public.leads (first_name, last_name, phone, email, license_type, message)
  values (btrim(p_first_name), btrim(p_last_name), normalized_phone, normalized_email, p_license_type, nullif(btrim(p_message), ''));
end;
$$;
revoke all on function public.submit_enrollment(text,text,text,text,text,text) from public;
grant execute on function public.submit_enrollment(text,text,text,text,text,text) to anon, authenticated;

create function public.convert_enrollment(p_lead_id uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  lead public.leads%rowtype;
  created_student uuid;
begin
  select * into strict lead from public.leads where id = p_lead_id for update;
  if lead.student_id is not null then return lead.student_id; end if;
  insert into public.students (first_name, last_name, phone, email, license_type)
  values (lead.first_name, lead.last_name, lead.phone, lead.email, lead.license_type)
  returning id into created_student;
  update public.leads set status = 'converted', student_id = created_student where id = p_lead_id;
  return created_student;
end;
$$;
revoke all on function public.convert_enrollment(uuid) from public;
grant execute on function public.convert_enrollment(uuid) to authenticated;

create index lessons_student_date_idx on public.lessons (student_id, scheduled_date desc);
create index lessons_date_time_idx on public.lessons (scheduled_date, start_time);
create index lessons_instructor_idx on public.lessons (instructor_id);
create index lessons_vehicle_idx on public.lessons (vehicle_id);
create index exams_student_date_idx on public.exams (student_id, exam_date desc);
create index exams_date_idx on public.exams (exam_date);
create index payments_student_date_idx on public.payments (student_id, payment_date desc);
create index payments_report_date_idx on public.payments (payment_date);
create index expenses_date_idx on public.expenses (expense_date);
