alter function public.has_role(uuid, public.app_role) set schema app_private;
alter function public.is_staff(uuid) set schema app_private;
alter function public.handle_new_user() set schema app_private;
alter function app_private.handle_new_user() set search_path = '';
alter function app_private.has_role(uuid, public.app_role) set search_path = '';
alter function app_private.is_staff(uuid) set search_path = '';
alter function public.update_updated_at_column() set search_path = '';
revoke all on function app_private.has_role(uuid, public.app_role) from public, anon;
revoke all on function app_private.is_staff(uuid) from public, anon;
revoke all on function app_private.handle_new_user() from public, anon, authenticated;
grant execute on function app_private.has_role(uuid, public.app_role) to authenticated;
grant execute on function app_private.is_staff(uuid) to authenticated;

create or replace function public.allow_assistant_request() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  requests integer;
begin
  if caller is null or not app_private.is_staff(caller) then return false; end if;
  insert into app_private.assistant_rate as rate (user_id, window_start, request_count)
  values (caller, date_trunc('minute', now()), 1)
  on conflict (user_id) do update set
    request_count = case when rate.window_start = excluded.window_start then least(rate.request_count + 1, 11) else 1 end,
    window_start = excluded.window_start
  returning request_count into requests;
  return requests <= 10;
end;
$$;

create function app_private.validate_payment_dates() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'pending' then
    new.due_on := coalesce(new.due_on, new.payment_date);
  elsif new.status = 'completed' then
    new.paid_on := coalesce(new.paid_on, new.payment_date);
  elsif new.status = 'refunded' and
    (new.paid_on is null or new.refunded_on is null or new.refunded_on < new.paid_on)
  then
    raise exception 'Le remboursement doit suivre un encaissement.' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' and old.status in ('completed', 'refunded') and new.status in ('pending', 'cancelled') then
    raise exception 'Un encaissement doit être remboursé pour être annulé.' using errcode = '23514';
  end if;
  if new.status in ('pending', 'cancelled') and new.paid_on is not null then
    raise exception 'Une date d’encaissement exige un paiement encaissé.' using errcode = '23514';
  end if;
  if new.status is distinct from 'refunded' then new.refunded_on := null; end if;

  return new;
end;
$$;
create trigger validate_payment_dates before insert or update of payment_date, paid_on, due_on, refunded_on, status
on public.payments for each row execute function app_private.validate_payment_dates();
