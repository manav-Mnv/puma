-- T59d: create_event is gone, coordinators get a shorter roster, own-area question changes are logged.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- 01, 03 registered students (same name), 02 coordinator, 04 volunteer, 05 other student,
-- c1 Alpha admin, 50 super admin, f1 faculty.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid, 't59p' || k || '@paruluniversity.ac.in', now(),
       jsonb_build_object('name', case when k in ('01', '03') then 'Same Name' else 'Person ' || k end)
from unnest(array['01','02','03','04','05','c1','50','f1']) k;
insert into public.departments (institute_id, name) values (1, 'Alpha');

update public.profiles
set student_id = '25UG5900' || right(id::text, 2), institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9876543210', personal_email = 't59x' || right(id::text, 2) || '@gmail.com',
    residence = 'hosteller', consent_at = now(), onboarded_at = now()
where right(id::text, 2) ~ '^0[1-5]$';
update public.profiles
set role = 'faculty', is_staff = true, staff_mis_id = 'EMP59' || upper(right(id::text, 2)), designation = 'Prof', institute_id = 1,
    phone = '9876543210', personal_email = 't59x' || right(id::text, 2) || '@gmail.com', consent_at = now(), onboarded_at = now()
where right(id::text, 2) in ('c1', 'f1');
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-000000000050';

create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || k, 'role', 'authenticated')::text, true);
$$;
-- People and events share one id pattern: events are e1, e2, ...
create function pg_temp.id(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || k)::uuid $$;
create function pg_temp.dept(n text) returns smallint language sql security definer as $$ select id from public.departments where name = n $$;
create function pg_temp.draft(k text) returns void language sql as $$
  select public.create_event_draft(jsonb_build_object('id', pg_temp.id(k), 'title', 'T59 ' || k, 'venue', 'Lab 1',
    'starts_at', now() + interval '1 day', 'ends_at', now() + interval '1 day 2 hours',
    'department_id', pg_temp.dept('Alpha')));
$$;
create function pg_temp.ask(k text, label text) returns void language sql as $$
  select public.set_event_questions(pg_temp.id(k), jsonb_build_array(
    jsonb_build_object('id', pg_temp.id('a' || right(k, 1)), 'kind', 'short_text', 'label', label)));
$$;
create function pg_temp.logged(k text) returns int language sql security definer as $$
  select count(*)::int from public.change_log where action = 'questions_changed' and target_id = pg_temp.id(k);
$$;
create function pg_temp.alerts() returns text language sql security definer as $$
  select coalesce(string_agg(right(user_id::text, 2), ',' order by user_id), '')
  from public.notifications where kind = 'questions_changed';
$$;

select is(to_regprocedure('public.create_event(jsonb)')::text, null, 'create_event is gone');

set local role authenticated;
select pg_temp.act_as('50');
select public.grant_admin(pg_temp.id('c1'), null, pg_temp.dept('Alpha'));

-- ---------------------------------------------------------------------------
-- Roster
-- ---------------------------------------------------------------------------
reset role;
insert into public.events (id, title, venue, starts_at, ends_at, department_id, creator_id, creator_role, status, is_verified)
values (pg_temp.id('e1'), 'T59 e1', 'Lab 1', now() - interval '30 minutes', now() + interval '1 hour',
  pg_temp.dept('Alpha'), pg_temp.id('f1'), 'faculty', 'published', true);
insert into public.registrations (event_id, user_id)
values (pg_temp.id('e1'), pg_temp.id('03')), (pg_temp.id('e1'), pg_temp.id('01'));
insert into public.attendance (registration_id, mode, scanned_by)
select id, 'scan', pg_temp.id('f1') from public.registrations
where event_id = pg_temp.id('e1') and user_id = pg_temp.id('01');
insert into public.event_helpers (event_id, user_id, added_by, role) values
  (pg_temp.id('e1'), pg_temp.id('02'), pg_temp.id('f1'), 'coordinator'),
  (pg_temp.id('e1'), pg_temp.id('04'), pg_temp.id('f1'), 'volunteer');
set local role authenticated;

select pg_temp.act_as('02');
select results_eq(
  $$ select full_name, student_id, parul_email, verification_status, course, year,
            registered_at is not null, checked_in_at is not null, check_in_mode
     from public.event_roster(pg_temp.id('e1')) $$,
  $$ values ('Same Name', '25UG590001', null::text, null::text, null::text, null::smallint, true, true, 'scan'),
            ('Same Name', '25UG590003', null::text, null::text, null::text, null::smallint, true, false, null::text) $$,
  'A coordinator sees names, numbers and arrival only, equal names ordered by person');

select pg_temp.act_as('f1');
select results_eq(
  $$ select student_id, parul_email, verification_status, course, year from public.event_roster(pg_temp.id('e1')) $$,
  $$ values ('25UG590001', 't59p01@paruluniversity.ac.in', 'verified', 'B.Tech', 1::smallint),
            ('25UG590003', 't59p03@paruluniversity.ac.in', 'verified', 'B.Tech', 1::smallint) $$,
  'The organiser sees every column');
select pg_temp.act_as('c1');
select results_eq(
  $$ select student_id, parul_email, verification_status, course, year from public.event_roster(pg_temp.id('e1')) $$,
  $$ values ('25UG590001', 't59p01@paruluniversity.ac.in', 'verified', 'B.Tech', 1::smallint),
            ('25UG590003', 't59p03@paruluniversity.ac.in', 'verified', 'B.Tech', 1::smallint) $$,
  'So does the area admin');

select pg_temp.act_as('04');
select throws_ok($$ select * from public.event_roster(pg_temp.id('e1')) $$, '42501', 'not_event_organizer', 'A volunteer cannot read the roster');
select pg_temp.act_as('05');
select throws_ok($$ select * from public.event_roster(pg_temp.id('e1')) $$, '42501', 'not_event_organizer', 'A student cannot read the roster');

-- A live event nobody reviewed and nobody published in their own area stays as before.
select pg_temp.act_as('f1');
select pg_temp.ask('e1', 'Shirt size');
select is(pg_temp.logged('e1'), 0, 'An older live event logs no question change');

-- ---------------------------------------------------------------------------
-- Published in the own area
-- ---------------------------------------------------------------------------
select pg_temp.act_as('c1');
select pg_temp.draft('e2');
select is((public.submit_event(pg_temp.id('e2'))).status::text, 'published', 'The area admin publishes at once');
select pg_temp.ask('e2', 'Shirt size');
select is(pg_temp.logged('e2'), 1, 'A new question is logged once');
select pg_temp.ask('e2', 'Shirt size');
select is(pg_temp.logged('e2'), 1, 'An unchanged save logs nothing');
select is(pg_temp.alerts(), '', 'Nobody is notified, as nobody approved it');
select pg_temp.act_as('05');
select throws_ok($$ select pg_temp.ask('e2', 'No') $$, '42501', 'not_event_organizer', 'A student cannot change the questions');

-- ---------------------------------------------------------------------------
-- Reviewed event
-- ---------------------------------------------------------------------------
select pg_temp.act_as('f1');
select pg_temp.draft('e3');
select is((public.submit_event(pg_temp.id('e3'))).status::text, 'pending', 'A faculty event waits');
select pg_temp.ask('e3', 'Shirt size');
select is(pg_temp.logged('e3'), 0, 'A change before approval is not logged');
select pg_temp.act_as('c1');
select public.decide_request('event', pg_temp.id('e3'), true);
select pg_temp.act_as('f1');
select pg_temp.ask('e3', 'Shirt size');
select is(pg_temp.logged('e3'), 0, 'An unchanged save after approval logs nothing');
select pg_temp.ask('e3', 'T-shirt size');
select is(pg_temp.logged('e3'), 1, 'A change after approval is logged');
select is(pg_temp.alerts(), 'c1', 'And the approver is notified');

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
reset role;
select is(has_function_privilege('authenticated', 'public.event_roster(uuid)', 'execute'), true, 'Signed-in people may call the roster');
select is(has_function_privilege('anon', 'public.event_roster(uuid)', 'execute'), false, 'Anon may not');
select is(has_function_privilege('anon', 'public.set_event_questions(uuid, jsonb)', 'execute'), false, 'Nor set questions');

select * from finish();
rollback;
