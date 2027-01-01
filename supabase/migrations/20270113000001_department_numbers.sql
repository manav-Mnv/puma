-- T60e: numbers by department for the staff website.
--
-- One row for each department, each institute (events of the whole institute) and
-- the university (events with neither) that has a finished event. Only counts leave
-- the database, never a person. Finished means the organiser marked it complete.
--
-- The Super Admin and university Admins see every row, an institute admin only the
-- rows of their own institute. Everyone else is refused, department admins too.

create function public.department_numbers()
returns table (
  institute_id smallint,
  institute_name text,
  department_id smallint,
  department_name text,
  events integer,
  registered integer,
  came integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_all boolean := public.is_admin();
begin
  if not v_all and not exists (select 1 from public.my_admin_institutes()) then
    raise exception 'not_allowed_to_see_numbers' using errcode = '42501';
  end if;

  return query
  select i.id, i.name, d.id, d.name,
         count(*)::int,
         sum(n.registered)::int,
         sum(n.came)::int
  from public.events e
  left join public.departments d on d.id = e.department_id
  left join public.institutes i on i.id = coalesce(d.institute_id, e.institute_id)
  cross join lateral (
    -- Came only counts people who are still registered, so it is never more than registered.
    select count(*) as registered, count(a.id) as came
    from public.registrations r
    left join public.attendance a on a.registration_id = r.id
    where r.event_id = e.id and r.status = 'registered'
  ) n
  where e.status = 'completed'
    and (v_all or i.id in (select public.my_admin_institutes()))
  group by i.id, d.id
  order by i.name nulls first, d.name nulls first;
end;
$$;

revoke all on function public.department_numbers() from public, anon;
grant execute on function public.department_numbers() to authenticated;
