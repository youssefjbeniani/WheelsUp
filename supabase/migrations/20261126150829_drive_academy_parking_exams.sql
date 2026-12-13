alter table public.exams
  drop constraint exams_exam_type_check,
  add constraint exams_exam_type_check check (exam_type in ('theory', 'practical', 'parking'));

alter table public.lessons
  drop constraint lessons_lesson_type_check,
  add constraint lessons_lesson_type_check check (lesson_type in ('theory', 'practical', 'exam_prep', 'parking')),
  drop constraint practical_resources,
  add constraint practical_resources check (
    status is distinct from 'scheduled' or lesson_type not in ('practical', 'exam_prep', 'parking')
    or (instructor_id is not null and vehicle_id is not null)
  ) not valid;

-- Parking uses the same booking and resource rules as other practical lessons.

create or replace function app_private.confirm_practical_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  permit text;
  specialization text;
  v public.vehicles%rowtype;
begin
  if new.status is distinct from 'scheduled'
     or new.lesson_type not in ('practical','exam_prep','parking')
     or new.instructor_id is null or new.vehicle_id is null then
    return new;
  end if;

  if tg_op = 'UPDATE'
    and (new.student_id, new.instructor_id, new.vehicle_id, new.scheduled_date, new.start_time, new.end_time, new.lesson_type, new.status)
     is not distinct from
        (old.student_id, old.instructor_id, old.vehicle_id, old.scheduled_date, old.start_time, old.end_time, old.lesson_type, old.status)
  then return new; end if;

  select upper(btrim(license_type)) into permit from public.students where id = new.student_id for share;
  select i.specialization into specialization from public.instructors i where i.id = new.instructor_id for share;
  select * into v from public.vehicles where id = new.vehicle_id for share;
  if app_private.instructor_supports_permit(specialization, permit) is not true then
    raise exception 'Le moniteur ne couvre pas la catégorie de permis de cet élève.' using errcode = '23514';
  end if;
  if app_private.vehicle_supports_permit(v, permit) is not true then
    raise exception 'Le véhicule ne correspond pas à la catégorie de permis de cet élève.' using errcode = '23514';
  end if;
  if v.insurance_expiry is null or v.insurance_expiry < new.scheduled_date then
    raise exception 'Renseignez une assurance valable à la date du cours.' using errcode = '23514';
  end if;
  if not v.inspection_exempt and (v.technical_inspection_expiry is null or v.technical_inspection_expiry < new.scheduled_date) then
    raise exception 'Renseignez une visite technique valable à la date du cours.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function app_private.guard_vehicle_eligibility() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.insurance_expiry, new.technical_inspection_expiry, new.vehicle_type, new.inspection_exempt, new.permit_e_compatible)
    is not distinct from (old.insurance_expiry, old.technical_inspection_expiry, old.vehicle_type, old.inspection_exempt, old.permit_e_compatible)
  then return new; end if;

  if exists (
    select 1 from public.lessons l join public.students s on s.id = l.student_id
    where l.vehicle_id = new.id and l.status = 'scheduled' and l.lesson_type in ('practical','exam_prep','parking')
      and l.scheduled_date + l.end_time > (now() at time zone 'Africa/Tunis')
      and (
        coalesce(new.insurance_expiry < l.scheduled_date, true)
        or (not new.inspection_exempt and coalesce(new.technical_inspection_expiry < l.scheduled_date, true))
        or app_private.vehicle_supports_permit(new, upper(btrim(s.license_type))) is not true
      )
  ) then
    raise exception 'Réaffectez les cours à venir avant de modifier les documents ou la catégorie du véhicule.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function app_private.guard_training_permit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'students' then
    if new.license_type is not distinct from old.license_type then return new; end if;
    if exists (
      select 1 from public.lessons l where l.student_id = new.id and l.status = 'scheduled'
      and l.lesson_type in ('practical','exam_prep','parking') and l.scheduled_date + l.end_time > (now() at time zone 'Africa/Tunis')
    ) then
      raise exception 'Réaffectez les cours à venir avant de changer le permis de l’élève.' using errcode = '23514';
    end if;
  else
    if new.specialization is not distinct from old.specialization then return new; end if;
    if exists (
      select 1 from public.lessons l join public.students s on s.id = l.student_id
      where l.instructor_id = new.id and l.status = 'scheduled' and l.lesson_type in ('practical','exam_prep','parking')
        and l.scheduled_date + l.end_time > (now() at time zone 'Africa/Tunis')
        and app_private.instructor_supports_permit(new.specialization, upper(btrim(s.license_type))) is not true
    ) then
      raise exception 'Réaffectez les cours à venir avant de changer la spécialisation du moniteur.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.analytics_report(p_from date, p_to date)
returns table (
  active_students bigint, new_students bigint, graduated_students bigint, inactive_students bigint, suspended_students bigint,
  active_instructors bigint, total_vehicles bigint, available_vehicles bigint, in_use_vehicles bigint,
  maintenance_vehicles bigint, out_of_service_vehicles bigint, lessons bigint, completed_lessons bigint,
  exam_passes bigint, exam_failures bigint, net_revenue numeric, expenses numeric, pending_revenue numeric, daily jsonb
)
language sql stable security invoker set search_path = '' as $$
  with bounds as (
    select p_from as first_day, p_to as last_day
    where p_to >= p_from and p_to - p_from <= 89 and p_to <= (now() at time zone 'Africa/Tunis')::date
      and exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin','instructor'))
  ),
  days as (
    select b.first_day + g.offset_days as day
    from bounds b cross join generate_series(0, b.last_day - b.first_day) as g(offset_days)
  ),
  lesson_rows as (
    select l.scheduled_date as day,
      count(*) filter (where l.lesson_type = 'theory') as theory,
      count(*) filter (where l.lesson_type = 'practical') as practical,
      count(*) filter (where l.lesson_type = 'exam_prep') as exam_prep,
      count(*) filter (where l.lesson_type = 'parking') as parking,
      count(*) as total, count(*) filter (where l.status = 'completed') as completed
    from bounds b join public.lessons l on l.scheduled_date between b.first_day and b.last_day
    where l.status in ('scheduled','completed')
    group by l.scheduled_date
  ),
  payment_events as (
    select p.paid_on as day, p.amount
    from bounds b join public.payments p on p.paid_on between b.first_day and b.last_day
    where p.status in ('completed','refunded')
    union all
    select p.refunded_on as day, -p.amount
    from bounds b join public.payments p on p.refunded_on between b.first_day and b.last_day
    where p.status = 'refunded'
  ),
  revenue_by_day as (
    select day, sum(amount) as total from payment_events group by day
  )
  select
    (select count(*) from public.students where status = 'active'),
    (select count(*) from public.students where registration_date between b.first_day and b.last_day),
    (select count(*) from public.students where status = 'graduated'),
    (select count(*) from public.students where status = 'inactive'),
    (select count(*) from public.students where status = 'suspended'),
    (select count(*) from public.instructors where status = 'active'),
    (select count(*) from public.vehicles),
    (select count(*) from public.vehicles where status = 'available'),
    (select count(*) from public.vehicles where status = 'in_use'),
    (select count(*) from public.vehicles where status = 'maintenance'),
    (select count(*) from public.vehicles where status = 'out_of_service'),
    coalesce((select sum(total) from lesson_rows), 0)::bigint,
    coalesce((select sum(completed) from lesson_rows), 0)::bigint,
    (select count(*) from public.exams where result = 'pass' and exam_date between b.first_day and b.last_day),
    (select count(*) from public.exams where result = 'fail' and exam_date between b.first_day and b.last_day),
    coalesce((select sum(total) from revenue_by_day), 0),
    coalesce((select sum(amount) from public.expenses where expense_date between b.first_day and b.last_day), 0),
    coalesce((select sum(amount) from public.payments where status = 'pending' and due_on between b.first_day and b.last_day), 0),
    (select jsonb_agg(jsonb_build_object(
       'day', d.day,
       'revenue', coalesce(r.total, 0),
       'theory', coalesce(l.theory, 0),
       'practical', coalesce(l.practical, 0),
       'examPrep', coalesce(l.exam_prep, 0),
       'parking', coalesce(l.parking, 0)
     ) order by d.day)
     from days d left join lesson_rows l on l.day = d.day left join revenue_by_day r on r.day = d.day)
  from bounds b;
$$;
