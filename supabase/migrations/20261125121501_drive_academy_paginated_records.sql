create index if not exists students_recent_idx on public.students (created_at desc, id);
create index if not exists leads_page_idx on public.leads (created_at desc, id);
create index if not exists payments_page_idx on public.payments (payment_date desc, id);

create function public.search_students(p_query text, p_status text)
returns setof public.students
language sql stable security invoker set search_path = '' as $$
  select s.* from public.students s
  where (p_status = 'all' or s.status = p_status)
    and (
      btrim(p_query) = ''
      or strpos(lower(concat_ws(' ', s.first_name, s.last_name)), lower(btrim(p_query))) > 0
      or strpos(lower(coalesce(s.email, '')), lower(btrim(p_query))) > 0
      or strpos(s.phone, btrim(p_query)) > 0
    );
$$;

create function public.search_leads(p_query text)
returns setof public.leads
language sql stable security invoker set search_path = '' as $$
  select l.* from public.leads l
  where btrim(p_query) = ''
     or strpos(lower(concat_ws(' ', l.first_name, l.last_name)), lower(btrim(p_query))) > 0
     or strpos(lower(coalesce(l.email, '')), lower(btrim(p_query))) > 0
     or strpos(l.phone, btrim(p_query)) > 0;
$$;

create view public.payment_directory
with (security_invoker = true) as
select p.*, s.first_name as student_first_name, s.last_name as student_last_name
from public.payments p left join public.students s on p.student_id = s.id;
revoke all on public.payment_directory from public, anon;
grant select on public.payment_directory to authenticated;

create function public.search_payments(p_query text)
returns setof public.payment_directory
language sql stable security invoker set search_path = '' as $$
  select p.* from public.payment_directory p
  where btrim(p_query) = ''
     or strpos(lower(concat_ws(' ', p.student_first_name, p.student_last_name)), lower(btrim(p_query))) > 0
     or strpos(lower(coalesce(p.description, '')), lower(btrim(p_query))) > 0
     or strpos(lower(coalesce(p.receipt_number, '')), lower(btrim(p_query))) > 0;
$$;

create function public.lead_count_summary()
returns table (total bigint, new_count bigint, converted bigint)
language sql stable security invoker set search_path = '' as $$
  select count(*), count(*) filter (where status = 'new'), count(*) filter (where student_id is not null)
  from public.leads;
$$;

create function public.payment_pending_summary()
returns table (pending_amount numeric, overdue_count bigint)
language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(amount), 0), count(*) filter (where due_on < (now() at time zone 'Africa/Tunis')::date)
  from public.payments where status = 'pending';
$$;

revoke all on function public.search_students(text, text), public.search_leads(text), public.search_payments(text),
  public.lead_count_summary(), public.payment_pending_summary() from public, anon;
grant execute on function public.search_students(text, text), public.search_leads(text), public.search_payments(text),
  public.lead_count_summary(), public.payment_pending_summary() to authenticated;
