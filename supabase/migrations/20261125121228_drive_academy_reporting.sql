create index if not exists payments_paid_on_idx on public.payments (paid_on) where status in ('completed', 'refunded');
create index if not exists payments_refunded_on_idx on public.payments (refunded_on) where status = 'refunded';
create index if not exists payments_due_on_idx on public.payments (due_on) where status = 'pending';
create index if not exists students_registration_idx on public.students (registration_date);

create function public.dashboard_summary()
returns table (
  active_students bigint, new_students bigint, active_instructors bigint, total_instructors bigint,
  available_vehicles bigint, maintenance_vehicles bigint, total_vehicles bigint,
  lessons_this_month bigint, lessons_last_month bigint, revenue numeric, exam_passes bigint, exam_failures bigint
)
language sql stable security invoker set search_path = '' as $$
  with school_calendar as (
    select (now() at time zone 'Africa/Tunis')::date as today,
           date_trunc('month', now() at time zone 'Africa/Tunis')::date as month_start
  ),
  periods as (
    select *, (month_start - interval '1 month')::date as last_start,
              (month_start + interval '1 month')::date as next_start
    from school_calendar
  )
  select
    (select count(*) from public.students where status = 'active'),
    (select count(*) from public.students where registration_date between p.month_start and p.today),
    (select count(*) from public.instructors where status = 'active'),
    (select count(*) from public.instructors),
    (select count(*) from public.vehicles where status = 'available'),
    (select count(*) from public.vehicles where status = 'maintenance'),
    (select count(*) from public.vehicles),
    (select count(*) from public.lessons where scheduled_date >= p.month_start and scheduled_date < p.next_start and status in ('scheduled','completed')),
    (select count(*) from public.lessons where scheduled_date >= p.last_start and scheduled_date < p.month_start and status in ('scheduled','completed')),
    coalesce((select sum(amount) from public.payments where status in ('completed','refunded') and paid_on between p.month_start and p.today), 0)
      - coalesce((select sum(amount) from public.payments where status = 'refunded' and refunded_on between p.month_start and p.today), 0),
    (select count(*) from public.exams where result = 'pass' and exam_date between p.month_start and p.today),
    (select count(*) from public.exams where result = 'fail' and exam_date between p.month_start and p.today)
  from periods p
  where exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin','instructor'));
$$;
revoke all on function public.dashboard_summary() from public, anon;
grant execute on function public.dashboard_summary() to authenticated;

create function public.analytics_report(p_from date, p_to date)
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
       'examPrep', coalesce(l.exam_prep, 0)
     ) order by d.day)
     from days d left join lesson_rows l on l.day = d.day left join revenue_by_day r on r.day = d.day)
  from bounds b;
$$;
revoke all on function public.analytics_report(date, date) from public, anon;
grant execute on function public.analytics_report(date, date) to authenticated;
