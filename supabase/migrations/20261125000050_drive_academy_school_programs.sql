alter table public.school_settings
  add column license_types text[] not null default array['A','B','C','D'],
  add constraint enabled_license_types check (
    cardinality(license_types) between 1 and 5
    and array_position(license_types, null) is null
    and license_types <@ array['A','B','C','D','E']::text[]
  );

drop function public.school_contact();
create function public.school_contact()
returns table(school_name text, address text, phone text, email text, license_types text[])
language sql stable security definer set search_path = '' as $$
  select school_name, address, phone, email, license_types from public.school_settings order by id limit 1;
$$;
revoke all on function public.school_contact() from public;
grant execute on function public.school_contact() to anon, authenticated;

create function app_private.validate_enrollment_license() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from public.school_settings where new.license_type = any(license_types)
  ) then
    raise exception 'Cette catégorie de permis n’est pas proposée.' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger validate_enrollment_license before insert on public.leads
for each row execute function app_private.validate_enrollment_license();

-- A settings limit applies to each instructor, matching the existing UI.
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

    if new.instructor_id is not null and (
      tg_op = 'INSERT' or old.status is distinct from 'scheduled'
      or new.scheduled_date <> old.scheduled_date or new.instructor_id is distinct from old.instructor_id
    ) then
      perform pg_advisory_xact_lock(214618, hashtext(new.instructor_id::text || new.scheduled_date::text));
      select max_lessons_per_day into daily_limit from public.school_settings order by id limit 1;
      if (select count(*) from public.lessons
          where scheduled_date = new.scheduled_date and instructor_id = new.instructor_id
            and status in ('scheduled', 'completed', 'no_show') and id <> new.id) >= daily_limit then
        raise exception 'Ce moniteur a atteint sa limite quotidienne de leçons.' using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end;
$$;
create or replace function public.submit_enrollment(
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
    or coalesce(p_license_type, '') not in ('A', 'B', 'C', 'D', 'E')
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

