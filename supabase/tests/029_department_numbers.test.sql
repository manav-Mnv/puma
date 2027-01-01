-- T60e: numbers by department, and who is refused.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- 01 to 03 students, f1 faculty, c1 department admin, c2 institute admin (institute 1),
-- c3 institute admin (institute 2), a1 university admin, 50 super admin.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid, 't60e' || k || '@paruluniversity.ac.in', now(),
       jsonb_build_object('name', 'Person ' || k)
from unnest(array['01','02','03','f1','c1','c2','c3','a1','50']) k;

insert into public.departments (institute_id, name) values (1, 'T60 Alpha'), (1, 'T60 Beta'), (2, 'T60 Gamma');
insert into public.departments (institute_id, name) values (null, 'T60 Hub');

update public.profiles set role = 'faculty' where id = '00000000-0000-0000-0000-0000000000f1';
update public.profiles set role = 'ad' where right(id::text, 2) in ('c1', 'c2', 'c3');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-000000000050';

create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || k, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.id(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || k)::uuid $$;
create function pg_temp.dept(n text) returns smallint language sql security definer as $$ select id from public.departments where name = n $$;

insert into public.admin_scopes (user_id, department_id) values (pg_temp.id('c1'), pg_temp.dept('T60 Alpha'));
insert into public.admin_scopes (user_id, institute_id) values (pg_temp.id('c2'), 1), (pg_temp.id('c3'), 2);

-- e1 and e2 finished in Alpha, e3 in Beta, e4 for all of institute 1, e5 in Gamma,
-- e6 university, e7 in the university department. e8 is still open, e9 was cancelled.
insert into public.events (id, title, venue, starts_at, ends_at, department_id, institute_id, creator_id, creator_role, status)
select pg_temp.id(k), 'T60 ' || k, 'Lab', now() - interval '2 days', now() - interval '1 day',
       pg_temp.dept(dept), inst::smallint, pg_temp.id('f1'), 'faculty', status::public.event_status
from (values
  ('e1', 'T60 Alpha', null, 'completed'), ('e2', 'T60 Alpha', null, 'completed'), ('e3', 'T60 Beta', null, 'completed'),
  ('e4', null, '1', 'completed'), ('e5', 'T60 Gamma', null, 'completed'), ('e6', null, null, 'completed'),
  ('e7', 'T60 Hub', null, 'completed'), ('e8', 'T60 Alpha', null, 'published'), ('e9', 'T60 Alpha', null, 'cancelled')
) v(k, dept, inst, status);

-- e1: three registered, two came. e2: nobody registered. e3: one came, one cancelled after being marked here.
insert into public.registrations (event_id, user_id, status)
select pg_temp.id(e), pg_temp.id(u), s::public.registration_status
from (values
  ('e1', '01', 'registered'), ('e1', '02', 'registered'), ('e1', '03', 'registered'),
  ('e3', '01', 'registered'), ('e3', '02', 'cancelled'),
  ('e4', '01', 'registered'), ('e5', '01', 'registered'), ('e6', '01', 'registered'), ('e7', '01', 'registered'),
  ('e8', '01', 'registered'), ('e9', '01', 'registered')
) v(e, u, s);
insert into public.attendance (registration_id, mode, scanned_by)
select r.id, 'scan', pg_temp.id('f1')
from public.registrations r
where (r.event_id, r.user_id) in (
  (pg_temp.id('e1'), pg_temp.id('01')), (pg_temp.id('e1'), pg_temp.id('02')),
  (pg_temp.id('e3'), pg_temp.id('01')), (pg_temp.id('e3'), pg_temp.id('02')),
  (pg_temp.id('e4'), pg_temp.id('01')), (pg_temp.id('e8'), pg_temp.id('01'))
);

-- One line per row: place, events, registered, came. Only the places made here.
create function pg_temp.numbers() returns text[] language sql as $$
  select array_agg(concat_ws('|', coalesce(n.department_name, case when n.institute_id is null then 'university' else 'institute ' || n.institute_id end),
                             n.events, n.registered, n.came)
                   order by coalesce(n.department_name, ''), n.institute_id nulls first)
  from public.department_numbers() n;
$$;

set local role authenticated;

select pg_temp.act_as('50');
select is(pg_temp.numbers(),
  array['university|1|1|0', 'institute 1|1|1|1', 'T60 Alpha|2|3|2', 'T60 Beta|1|1|1', 'T60 Gamma|1|1|0', 'T60 Hub|1|1|0'],
  'the super admin sees every finished event, and only finished ones');
select pg_temp.act_as('a1');
select is(array_length(pg_temp.numbers(), 1), 6, 'a university admin sees every row');
select ok((select institute_name is null from public.department_numbers() where department_id = pg_temp.dept('T60 Hub')),
  'a university department has no institute');

select pg_temp.act_as('c2');
select is(pg_temp.numbers(), array['institute 1|1|1|1', 'T60 Alpha|2|3|2', 'T60 Beta|1|1|1'],
  'an institute admin sees only their own institute');
select pg_temp.act_as('c3');
select is(pg_temp.numbers(), array['T60 Gamma|1|1|0'], 'another institute admin sees only theirs');

select pg_temp.act_as('c1');
select throws_ok('select * from public.department_numbers()', '42501', 'not_allowed_to_see_numbers',
  'a department admin is refused');
select pg_temp.act_as('f1');
select throws_ok('select * from public.department_numbers()', '42501', 'not_allowed_to_see_numbers',
  'the faculty member who made the events is refused');
select pg_temp.act_as('01');
select throws_ok('select * from public.department_numbers()', '42501', 'not_allowed_to_see_numbers',
  'a student is refused');

reset role;
delete from public.admin_scopes where user_id = pg_temp.id('c2');
set local role authenticated;
select pg_temp.act_as('c2');
select throws_ok('select * from public.department_numbers()', '42501', 'not_allowed_to_see_numbers',
  'an institute admin who was removed is refused');

select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok('select * from public.department_numbers()', '42501', 'not_allowed_to_see_numbers',
  'a request with no person is refused');

reset role;
select ok(not has_function_privilege('anon', 'public.department_numbers()', 'execute'), 'signed out cannot call it');
select ok(has_function_privilege('authenticated', 'public.department_numbers()', 'execute'), 'signed in can call it');
select ok(not has_function_privilege('public', 'public.department_numbers()', 'execute'), 'no grant to everyone');

select * from finish();
rollback;
