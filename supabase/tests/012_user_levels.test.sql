-- T24 (ADR-012): club teams, approvers by department, roles, change log.
begin;
create extension if not exists pgtap with schema extensions;
select plan(54);

-- People: s1..s7 students, ad1 (CSE), ad2 (Mechanical), a1..a3 admins, 50 super admin, f1 faculty.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid, 'p' || k || '@paruluniversity.ac.in', now(), jsonb_build_object('name', 'Person ' || k)
from unnest(array['01','02','03','04','05','06','07','c1','c2','a1','a2','a3','50','f1']) k;
insert into public.departments (institute_id, name) values (1, 'CSE'), (1, 'Mechanical');
update public.profiles
set student_id = '25UG0000' || right(id::text, 2), institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9876543210', personal_email = 'x' || right(id::text, 2) || '@gmail.com',
    residence = 'hosteller', consent_at = now(), onboarded_at = now()
where right(id::text, 2) ~ '^0[1-7]$';
update public.profiles set role = 'super_admin' where right(id::text, 2) = '50';
update public.profiles set role = 'faculty' where right(id::text, 2) = 'f1';
update public.profiles set role = 'admin' where right(id::text, 2) in ('a1', 'a2');
truncate public.change_log;

create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || k, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.pid(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || k)::uuid $$;
create function pg_temp.dept(n text) returns smallint language sql as $$ select id from public.departments where name = n $$;
create function pg_temp.club(n text) returns uuid language sql security definer as $$ select id from public.clubs where name = n $$;
create function pg_temp.event(n text) returns uuid language sql security definer as $$ select id from public.events where title = n $$;
create function pg_temp.role_of(k text) returns text language sql security definer as $$ select role::text from public.profiles where id = pg_temp.pid(k) $$;
create function pg_temp.log_count(a text) returns int language sql security definer as $$ select count(*)::int from public.change_log where action = a $$;
create function pg_temp.new_event(t text, c text) returns text language sql as $$
  select public.create_event_draft(jsonb_build_object('title', t, 'venue', 'Lab 1', 'starts_at', now() + interval '1 day',
    'ends_at', now() + interval '1 day 2 hours', 'club_id', pg_temp.club(c),
    'department_id', pg_temp.dept('Mechanical')));
  select (public.submit_event(pg_temp.event(t))).status::text;
$$;
-- The app has no request form since T40, but requests sent before it still have to be decided.
create function pg_temp.request_club(n text, d text, dept smallint default null) returns void language sql security definer as $$
  insert into public.clubs (name, description, lead_id, department_id) values (n, d, auth.uid(), dept);
$$;
set local role authenticated;

-- Roles -----------------------------------------------------------------
select pg_temp.act_as('a1');
select throws_ok($$ select public.set_role(pg_temp.pid('c1'), 'ad') $$, '22023', 'department_required', 'An approver needs a department');
select lives_ok($$ select public.set_role(pg_temp.pid('c1'), 'ad', pg_temp.dept('CSE')) $$, 'Admin makes a CSE approver');
select lives_ok($$ select public.set_role(pg_temp.pid('c2'), 'ad', pg_temp.dept('Mechanical')) $$, 'Admin makes a Mechanical approver');
select throws_ok($$ select public.set_role(pg_temp.pid('01'), 'club_lead') $$, '22023', 'host_comes_from_team', 'Club Lead is not a role you give');
select throws_ok($$ select public.set_role(pg_temp.pid('a3'), 'admin') $$, '42501', 'not_allowed_to_set_role', 'Admins cannot make Admins');
select throws_ok($$ select public.set_role(pg_temp.pid('01'), 'super_admin') $$, '42501', 'not_allowed_to_set_role', 'Nobody becomes Super Admin from the app');
select pg_temp.act_as('50');
select lives_ok($$ select public.set_role(pg_temp.pid('a3'), 'admin') $$, 'Super Admin makes the third Admin');
select throws_ok($$ select public.set_role(pg_temp.pid('f1'), 'admin') $$, '22023', 'too_many_admins', 'A fourth Admin is refused');

-- Departments -----------------------------------------------------------
select pg_temp.act_as('01');
select throws_ok($$ select public.add_department(1::smallint, 'Civil') $$, '42501', 'not_admin', 'Students cannot add departments');
select pg_temp.act_as('a1');
select is((select name from public.add_department(1::smallint, '  Civil   Engineering ')), 'Civil Engineering', 'Admin adds a department, spaces cleaned');
select is((select id from public.add_department(1::smallint, 'cse')), pg_temp.dept('CSE'), 'The same department is not added twice');

-- Approvers see only their department ----------------------------------
select pg_temp.act_as('01');
select lives_ok($$ select pg_temp.request_club('Code Club', 'Coding', pg_temp.dept('CSE')) $$, 'Student asks for a CSE club');
select lives_ok($$ select pg_temp.request_club('No Home Club', 'No department') $$, 'A club can be asked for without a department');
select pg_temp.act_as('c1');
select results_eq($$ select title, department from public.review_queue() $$, $$ values ('Code Club', 'CSE') $$, 'CSE approver sees only the CSE request');
select is((select count(*)::int from public.clubs), 1, 'CSE approver cannot read the other waiting club');
select pg_temp.act_as('c2');
select is((select count(*)::int from public.review_queue()), 0, 'Mechanical approver sees nothing');
select is((select count(*)::int from public.clubs), 0, 'Mechanical approver cannot read a waiting CSE club');
select throws_ok($$ select public.decide_request('club', pg_temp.club('Code Club'), true) $$, '42501', 'not_your_request', 'Mechanical approver cannot decide it');
select pg_temp.act_as('a1');
select is((select count(*)::int from public.review_queue()), 2, 'Admin sees every request');
reset role;
select is((select string_agg(right(user_id::text, 2), ',' order by user_id) from public.notifications where kind = 'request' and body = 'Code Club'),
  'c1', 'Only the CSE approver is alerted');
select is((select count(*)::int from public.notifications where kind = 'request' and body = 'No Home Club'),
  4, 'Without an approver, every Admin is alerted');
set local role authenticated;
select pg_temp.act_as('c1');
select lives_ok($$ select public.decide_request('club', pg_temp.club('Code Club'), true) $$, 'CSE approver approves it');
select is(pg_temp.role_of('01'), 'club_lead', 'The person who asked is now a host');

-- Club team --------------------------------------------------------------
select pg_temp.act_as('01');
select throws_ok($$ select pg_temp.new_event('Too early', 'Code Club') $$, '22023', 'club_needs_team', 'One person is not a team');
select throws_ok($$ select public.set_club_team(pg_temp.club('Code Club'), pg_temp.pid('02'), true) $$, '22023', 'not_club_member', 'Only members can join the team');
reset role;
insert into public.club_members (club_id, user_id) select pg_temp.club('Code Club'), pg_temp.pid('0' || g) from generate_series(2, 7) g;
set local role authenticated;
select pg_temp.act_as('02');
select throws_ok($$ select public.set_club_team(pg_temp.club('Code Club'), pg_temp.pid('02'), true) $$, '42501', 'not_club_team', 'A member cannot put themself on the team');
select throws_ok($$ select * from public.club_people(pg_temp.club('Code Club')) $$, '42501', 'not_club_team', 'A member cannot list the people');
select throws_ok($$ update public.club_members set is_team = true $$, '42501', null, 'The table cannot be written directly');
select pg_temp.act_as('01');
select lives_ok($$ select public.set_club_team(pg_temp.club('Code Club'), pg_temp.pid('0' || g), true) from generate_series(2, 5) g $$, 'The team grows to five');
-- The limit is 8 since T62. The refusal of a ninth person is tested in 026.
select lives_ok($$ select public.set_club_team(pg_temp.club('Code Club'), pg_temp.pid('06'), true) $$, 'A sixth person fits');
select public.set_club_team(pg_temp.club('Code Club'), pg_temp.pid('06'), false);
select is((select count(*)::int from public.club_people(pg_temp.club('Code Club')) where on_team), 5, 'The team sees its people');
select is(pg_temp.role_of('05'), 'club_lead', 'A new team member is a host');

-- All equal: another member runs the event ------------------------------
select is(pg_temp.new_event('Hack Night', 'Code Club'), 'pending', 'A club event waits for approval');
select pg_temp.act_as('02');
select ok(public.is_event_organizer(pg_temp.event('Hack Night')), 'Another team member can run it');
select is((select count(*)::int from public.event_feed where title = 'Hack Night'), 1, 'Another team member can see it while it waits');
select pg_temp.act_as('06');
select ok(not public.is_event_organizer(pg_temp.event('Hack Night')), 'A member outside the team cannot run it');
select is((select count(*)::int from public.event_feed where title = 'Hack Night'), 0, 'A member outside the team cannot see it');
select pg_temp.act_as('c2');
select throws_ok($$ select public.decide_request('event', pg_temp.event('Hack Night'), true) $$, '42501', 'not_your_request', 'The club decides the department, not the sender');
select throws_ok($$ select * from public.event_roster(pg_temp.event('Hack Night')) $$, '42501', 'not_event_organizer', 'Another department cannot read the attendance sheet');
select pg_temp.act_as('c1');
select lives_ok($$ select * from public.event_roster(pg_temp.event('Hack Night')) $$, 'The own department can read the attendance sheet');

-- Nobody decides their own request --------------------------------------
reset role;
insert into public.club_members (club_id, user_id) values (pg_temp.club('Code Club'), pg_temp.pid('c1')), (pg_temp.club('Code Club'), pg_temp.pid('a1'));
update public.club_members set is_team = false where club_id = pg_temp.club('Code Club') and user_id in (pg_temp.pid('04'), pg_temp.pid('05'));
update public.club_members set is_team = true where club_id = pg_temp.club('Code Club') and user_id in (pg_temp.pid('c1'), pg_temp.pid('a1'));
set local role authenticated;
select is(pg_temp.role_of('c1') || ',' || pg_temp.role_of('05'), 'ad,student', 'An approver keeps their role; a removed student loses host');
select throws_ok($$ select public.decide_request('event', pg_temp.event('Hack Night'), true) $$, '42501', 'not_your_request', 'An approver on the team cannot approve it');
select pg_temp.act_as('a1');
select throws_ok($$ select public.decide_request('event', pg_temp.event('Hack Night'), true) $$, '42501', 'not_your_request', 'An Admin on the team cannot approve it');
select pg_temp.act_as('a2');
select lives_ok($$ select public.decide_request('event', pg_temp.event('Hack Night'), true) $$, 'Another Admin approves it');

-- Hand over and leave ----------------------------------------------------
select lives_ok($$ select public.set_club_team(pg_temp.club('Code Club'), pg_temp.pid(k), false) from unnest(array['c1', 'a1', '03']) k $$, 'An Admin can change any team');
select pg_temp.act_as('01');
select throws_ok($$ select public.set_club_team(pg_temp.club('Code Club'), pg_temp.pid('02'), false) $$, '22023', 'club_team_too_small', 'A team cannot drop below two');
select throws_ok($$ select public.leave_club(pg_temp.club('Code Club')) $$, '22023', 'club_team_too_small', 'Nor by leaving');
select public.set_club_team(pg_temp.club('Code Club'), pg_temp.pid('06'), true);
select lives_ok($$ select public.leave_club(pg_temp.club('Code Club')) $$, 'With a third person, the first can leave');
select ok(not public.is_event_organizer(pg_temp.event('Hack Night')) and pg_temp.role_of('01') = 'student', 'Who leaves loses the events and the role');

-- Change log --------------------------------------------------------------
select pg_temp.act_as('02');
select public.update_event(pg_temp.event('Hack Night'), jsonb_build_object('title', 'Hack Night', 'venue', 'Lab 9',
  'starts_at', now() + interval '1 day', 'ends_at', now() + interval '1 day 2 hours'));
select is((select count(*)::int from public.change_log), 0, 'Hosts cannot read the log');
select throws_ok($$ select * from public.read_change_log() $$, '42501', 'not_super_admin', 'Nor through the function');
select pg_temp.act_as('50');
select results_eq($$ select actor_name, action, subject, details from public.read_change_log(null, 1) $$,
  $$ values ('Person 02', 'event_edited', 'Hack Night', '{"venue": {"from": "Lab 1", "to": "Lab 9"}}'::jsonb) $$, 'An edit is logged with who, what, before and after');
select ok(pg_temp.log_count('role_changed') > 0 and pg_temp.log_count('club_approved') = 1 and pg_temp.log_count('event_approved') = 1
  and pg_temp.log_count('team_added') > 0 and pg_temp.log_count('team_removed') > 0, 'Approvals, roles and teams are logged');
select throws_ok($$ delete from public.change_log $$, '42501', null, 'The Super Admin cannot delete the log');

reset role;
select * from finish();
rollback;
