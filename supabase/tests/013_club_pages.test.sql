-- T40 (ADR-016): staff add clubs, and a club page shows past events with turnout.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- People: 01..03 students, 04 has not finished sign-up, f1 faculty, c1 approver (CSE), c2 approver without a department, a1 admin.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid, 'p' || k || '@paruluniversity.ac.in', now(), jsonb_build_object('name', 'Person ' || k)
from unnest(array['01','02','03','04','f1','c1','c2','a1']) k;
insert into public.departments (institute_id, name) values (1, 'CSE'), (1, 'Mechanical');
update public.profiles
set student_id = '25UG0000' || translate(right(id::text, 2), 'f', '9'), institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9876543210', personal_email = 'x' || right(id::text, 2) || '@gmail.com', gender = 'male',
    residence = 'hosteller', consent_at = now(), onboarded_at = now()
where right(id::text, 2) ~ '^(0[1-3]|f1)$';
update public.profiles set student_id = '25UG000004' where right(id::text, 2) = '04';
update public.profiles set role = 'faculty' where right(id::text, 2) = 'f1';
update public.profiles set role = 'admin' where right(id::text, 2) = 'a1';
update public.profiles set role = 'ad' where right(id::text, 2) in ('c1', 'c2');
update public.profiles set department_id = (select id from public.departments where name = 'CSE') where right(id::text, 2) = 'c1';
truncate public.change_log;

create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || k, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.pid(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || k)::uuid $$;
create function pg_temp.dept(n text) returns smallint language sql as $$ select id from public.departments where name = n $$;
create function pg_temp.club(n text) returns uuid language sql security definer as $$ select id from public.clubs where name = n $$;
create function pg_temp.role_of(k text) returns text language sql security definer as $$ select role::text from public.profiles where id = pg_temp.pid(k) $$;

select hasnt_function('public', 'request_club', 'Nobody can request a club from the app any more');
select ok(not has_function_privilege('anon', 'public.add_club(text, text, text, smallint)', 'execute')
  and not has_function_privilege('anon', 'public.club_past_events(uuid)', 'execute'), 'Signed-out people can call neither function');
set local role authenticated;

-- Who may add a club
select pg_temp.act_as('01');
select throws_ok($$ select public.add_club('My Club', '', '25UG000001', pg_temp.dept('CSE')) $$, '42501', 'not_reviewer', 'A student cannot add a club');
select throws_ok($$ insert into public.clubs (name, lead_id) values ('My Club', pg_temp.pid('01')) $$, '42501', null, 'Nor write to the table');
select pg_temp.act_as('f1');
select throws_ok($$ select public.add_club('My Club', '', '25UG000001', pg_temp.dept('CSE')) $$, '42501', 'not_reviewer', 'Faculty cannot either');
select pg_temp.act_as('c2');
select throws_ok($$ select public.add_club('My Club', '', '25UG000001', pg_temp.dept('CSE')) $$, '22023', 'club_department_required', 'An approver without a department cannot, even by naming one');

-- The approver
select pg_temp.act_as('c1');
select throws_ok($$ select public.add_club('Robotics Club', '', '99UG999999') $$, '22023', 'person_not_found', 'The first person must have an account');
select throws_ok($$ select public.add_club('Robotics Club', '', '  ') $$, '22023', 'person_not_found', 'An empty ID matches nobody');
select throws_ok($$ select public.add_club('Robotics Club', '', '25UG000004') $$, '22023', 'person_not_found', 'Nor somebody who has not finished sign-up');
select throws_ok($$ select public.add_club('R', '', '25UG000001') $$, '22023', 'invalid_club', 'A name needs 3 characters');
select is((select status::text || '/' || department_id from public.add_club('  Robotics   Club ', 'Robots', ' 25ug 000001 ', pg_temp.dept('Mechanical'))),
  'approved/' || pg_temp.dept('CSE'), 'An approver adds a club, always in their own department');
select is(pg_temp.role_of('01'), 'club_lead', 'The first person is now a host');
select throws_ok($$ select public.add_club('Robotics Club', '', '25UG000002') $$, '23505', 'club_name_taken', 'Club names are unique, spaces cleaned');

-- The Admin
select pg_temp.act_as('a1');
select throws_ok($$ select public.add_club('AI Club', '', '25UG000002') $$, '22023', 'club_department_required', 'An Admin must choose a department');
select throws_ok($$ select public.add_club('AI Club', '', '25UG000002', 9999::smallint) $$, '22023', 'invalid_club', 'And one that exists');
select lives_ok($$ select public.add_club('AI Club', '', 'PF1@paruluniversity.ac.in', pg_temp.dept('Mechanical')) $$, 'A Parul email works too');
select is(pg_temp.role_of('f1'), 'faculty', 'Faculty keep their role');

reset role;
select results_eq($$ select user_id, is_team from public.club_members where club_id = pg_temp.club('Robotics Club') $$,
  $$ values (pg_temp.pid('01'), true) $$, 'The first person is on the team');
select is((select link from public.notifications where user_id = pg_temp.pid('01') and body = 'Robotics Club'),
  '/club/' || pg_temp.club('Robotics Club') || '/team', 'And is told to add the rest of the team');
select results_eq($$ select action, actor_id from public.change_log where action like 'club%' order by id $$,
  $$ values ('club_added', pg_temp.pid('c1')), ('club_added', pg_temp.pid('a1')) $$, 'The log says who added the clubs');

-- Past events with turnout
insert into public.events (title, venue, starts_at, ends_at, club_id, creator_id, creator_role, organizer_name, status)
select t, 'Lab 1', now() - d, now() - d + interval '2 hours', pg_temp.club('Robotics Club'), pg_temp.pid('01'), 'club_lead', 'Robotics Club', s::public.event_status
from (values ('Demo Day', interval '20 days', 'completed'), ('Line Race', interval '5 days', 'published'), ('Called Off', interval '4 days', 'cancelled'),
             ('Never Approved', interval '3 days', 'pending'), ('Robot Sumo', interval '-2 days', 'published')) v(t, d, s);
insert into public.registrations (event_id, user_id)
select e.id, pg_temp.pid(k) from public.events e, unnest(array['01','02','03']) k where e.title = 'Demo Day';
insert into public.attendance (registration_id, mode)
select r.id, 'manual' from public.registrations r where r.user_id in (pg_temp.pid('02'), pg_temp.pid('03'));
set local role authenticated;
select pg_temp.act_as('03');
select results_eq($$ select title, came from public.club_past_events(pg_temp.club('Robotics Club')) $$,
  $$ values ('Line Race', 0), ('Demo Day', 2) $$, 'Anyone signed in sees past events and how many came, newest first, and no cancelled or unapproved ones');
select is((select count(*)::int from public.club_past_events(pg_temp.club('AI Club'))), 0, 'A new club has none');
select pg_temp.act_as('f1');
select is((select count(*)::int from public.attendance), 0, 'Who came stays private');
reset role;
update public.clubs set status = 'archived' where name = 'Robotics Club';
set local role authenticated;
select is((select count(*)::int from public.club_past_events(pg_temp.club('Robotics Club'))), 0, 'A closed club shows nothing');

reset role;
select * from finish();
rollback;
