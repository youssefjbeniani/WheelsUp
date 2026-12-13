alter table public.vehicles
  add column permit_e_compatible boolean not null default false,
  add column inspection_exempt boolean not null default false;

create function app_private.vehicle_supports_permit(v public.vehicles, permit text)
returns boolean language sql immutable set search_path = '' as $$
  select case permit
    when 'A' then v.vehicle_type = 'motorcycle'
    when 'B' then v.vehicle_type = 'car'
    when 'C' then v.vehicle_type = 'truck'
    when 'D' then v.vehicle_type = 'bus'
    when 'E' then v.permit_e_compatible and v.vehicle_type in ('car','truck','bus')
    else false end;
$$;

create function app_private.instructor_supports_permit(specialization text, permit text)
returns boolean language sql immutable set search_path = '' as $$
  select upper(btrim(specialization)) = permit or (upper(btrim(specialization)) = 'AB' and permit in ('A','B'));
$$;

create function app_private.confirm_practical_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  permit text;
  specialization text;
  v public.vehicles%rowtype;
begin
  if new.status is distinct from 'scheduled'
     or new.lesson_type not in ('practical','exam_prep')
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
create trigger confirm_practical_booking
before insert or update of student_id, instructor_id, vehicle_id, lesson_type, status, scheduled_date, start_time, end_time
on public.lessons for each row execute function app_private.confirm_practical_booking();

create function app_private.guard_vehicle_eligibility() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.insurance_expiry, new.technical_inspection_expiry, new.vehicle_type, new.inspection_exempt, new.permit_e_compatible)
    is not distinct from (old.insurance_expiry, old.technical_inspection_expiry, old.vehicle_type, old.inspection_exempt, old.permit_e_compatible)
  then return new; end if;

  if exists (
    select 1 from public.lessons l join public.students s on s.id = l.student_id
    where l.vehicle_id = new.id and l.status = 'scheduled' and l.lesson_type in ('practical','exam_prep')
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
create trigger guard_vehicle_eligibility before update of insurance_expiry, technical_inspection_expiry, vehicle_type, inspection_exempt, permit_e_compatible
on public.vehicles for each row execute function app_private.guard_vehicle_eligibility();

create function app_private.guard_training_permit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'students' then
    if new.license_type is not distinct from old.license_type then return new; end if;
    if exists (
      select 1 from public.lessons l where l.student_id = new.id and l.status = 'scheduled'
      and l.lesson_type in ('practical','exam_prep') and l.scheduled_date + l.end_time > (now() at time zone 'Africa/Tunis')
    ) then
      raise exception 'Réaffectez les cours à venir avant de changer le permis de l’élève.' using errcode = '23514';
    end if;
  else
    if new.specialization is not distinct from old.specialization then return new; end if;
    if exists (
      select 1 from public.lessons l join public.students s on s.id = l.student_id
      where l.instructor_id = new.id and l.status = 'scheduled' and l.lesson_type in ('practical','exam_prep')
        and l.scheduled_date + l.end_time > (now() at time zone 'Africa/Tunis')
        and app_private.instructor_supports_permit(new.specialization, upper(btrim(s.license_type))) is not true
    ) then
      raise exception 'Réaffectez les cours à venir avant de changer la spécialisation du moniteur.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger guard_student_permit before update of license_type on public.students for each row execute function app_private.guard_training_permit();
create trigger guard_instructor_permit before update of specialization on public.instructors for each row execute function app_private.guard_training_permit();
