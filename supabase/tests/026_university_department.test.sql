-- T62 (ADR-024, ADR-025): a department directly under the university, club members added by number, team of 8.
begin;
create extension if not exists pgtap with schema extensions;
select plan(148);

-- 01..13 and 21 verified students (01 leads T62 Swift, 02 joins its team, 21 leads another club),
-- 14 has an ID but never finished sign-up, 15 is signing up, 16 unverified student (Gmail),
-- c1 Hub admin, c2 institute 1 admin, c3 Hub admin who loses it, c4 Alpha admin,
-- a1 university-wide admin, 50 super admin, f1 faculty.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid,
       't62p' || k || case when k = '16' then '@gmail.com' else '@paruluniversity.ac.in' end,
       now(), jsonb_build_object('name', 'Person ' || k)
from unnest(array['01','02','03','04','05','06','07','08','09','10','11','12','13','14','15','16','21',
                  'c1','c2','c3','c4','a1','50','f1']) k;
insert into public.departments (institute_id, name) values (1, 'T62 Alpha'), (2, 'T62 Gamma');

update public.profiles
set student_id = '25UG6200' || right(id::text, 2), institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9876543210', personal_email = 't62x' || right(id::text, 2) || '@gmail.com',
    residence = 'hosteller', consent_at = now(), onboarded_at = now()
where right(id::text, 2) ~ '^(0[1-9]|1[01236]|21)$';
update public.profiles set student_id = '25UG620014' where right(id::text, 2) = '14';
update public.profiles
set role = 'faculty', is_staff = true, staff_mis_id = 'EMP62' || upper(right(id::text, 2)), designation = 'Prof', institute_id = 1,
    phone = '9876543210', personal_email = 't62x' || right(id::text, 2) || '@gmail.com', consent_at = now(), onboarded_at = now()
where right(id::text, 2) in ('c1', 'c2', 'c3', 'c4', 'f1');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-000000000050';

create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || k, 'role', 'authenticated')::text, true);
$$;
-- People and events share one id pattern: events are e1, e2, ...
create function pg_temp.id(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || k)::uuid $$;
create function pg_temp.dept(n text) returns smallint language sql security definer as $$ select min(id) from public.departments where name = n $$;
create function pg_temp.club(n text) returns uuid language sql security definer as $$ select id from public.clubs where name = n $$;
create function pg_temp.scope_id(k text) returns bigint language sql security definer as $$
  select min(id) from public.admin_scopes where user_id = pg_temp.id(k);
$$;
create function pg_temp.event_state(k text) returns text language sql security definer as $$
  select status::text || '|' || (department_id = pg_temp.dept('T62 Hub'))::text || '|' || coalesce(institute_id::text, 'none')
  from public.events where id = pg_temp.id(k);
$$;
-- member | team | none
create function pg_temp.place(c text, k text) returns text language sql security definer as $$
  select coalesce((select case when is_team then 'team' else 'member' end
                   from public.club_members where club_id = pg_temp.club(c) and user_id = pg_temp.id(k)), 'none');
$$;
create function pg_temp.team_size(c text) returns int language sql security definer as $$
  select count(*)::int from public.club_members where club_id = pg_temp.club(c) and is_team;
$$;
create function pg_temp.role_of(k text) returns text language sql security definer as $$
  select role::text from public.profiles where id = pg_temp.id(k);
$$;
create function pg_temp.log_count(a text, k text) returns int language sql security definer as $$
  select count(*)::int from public.change_log where action = a and person_id = pg_temp.id(k);
$$;
create function pg_temp.told(k text, knd text) returns int language sql security definer as $$
  select count(*)::int from public.notifications where user_id = pg_temp.id(k) and kind = knd;
$$;
create function pg_temp.ev(t text, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('title', t, 'venue', 'Lab 1', 'starts_at', now() + interval '1 day',
    'ends_at', now() + interval '1 day 2 hours') || extra;
$$;
create function pg_temp.draft(k text, extra jsonb default '{}') returns void language sql as $$
  select public.create_event_draft(pg_temp.ev('T62 ' || k, extra || jsonb_build_object('id', pg_temp.id(k))));
$$;
create function pg_temp.submit(k text) returns text language sql as $$
  select (public.submit_event(pg_temp.id(k))).status::text;
$$;
create function pg_temp.signup(dept smallint, institute int) returns jsonb language sql as $$
  select jsonb_build_object('full_name', 'Asha Patel', 'student_id', '25UG620015', 'institute_id', institute,
    'department_id', dept, 'gender', 'prefer_not_to_say', 'programme', 'B.Tech CSE', 'programme_years', 4,
    'semester', 3, 'phone', '9876543210', 'residence', 'hosteller', 'consent', true);
$$;
-- The functions of this task are called from here, so a missing one fails its own test.
set local check_function_bodies = off;
create function pg_temp.new_club(n text, lead text, dept smallint) returns void language sql as $$
  select public.create_club(jsonb_build_object('name', n, 'lead', '25UG6200' || lead, 'department_id', dept));
$$;
create function pg_temp.add(num text) returns jsonb language sql as $$ select public.add_club_member(pg_temp.club('T62 Swift'), num) $$;
create function pg_temp.add_other(num text) returns jsonb language sql as $$ select public.add_club_member(pg_temp.club('T62 Other'), num) $$;
create function pg_temp.drop_member(k text) returns void language sql as $$
  select public.remove_club_member(pg_temp.club('T62 Swift'), pg_temp.id(k));
$$;

-- ---------------------------------------------------------------------------
-- Who can add a university department
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act_as('50');
select public.grant_admin(pg_temp.id('c2'), 1::smallint);
select public.grant_admin(pg_temp.id('c4'), null, pg_temp.dept('T62 Alpha'));

select pg_temp.act_as('01');
select throws_ok($$ select public.add_department(null::smallint, 'T62 Hub') $$, '42501', 'not_admin', 'A student cannot add one');
select pg_temp.act_as('f1');
select throws_ok($$ select public.add_department(null::smallint, 'T62 Hub') $$, '42501', 'not_admin', 'Nor faculty');
select pg_temp.act_as('c4');
select throws_ok($$ select public.add_department(null::smallint, 'T62 Hub') $$, '42501', 'not_admin', 'Nor a department admin');
select pg_temp.act_as('c2');
select throws_ok($$ select public.add_department(null::smallint, 'T62 Hub') $$, '42501', 'not_admin', 'Nor an institute admin');
select lives_ok($$ select public.add_department(1::smallint, 'T62 Beta') $$, 'Who still adds one to their own institute');
select throws_ok($$ insert into public.departments (name) values ('T62 Direct') $$, '42501', null, 'The table cannot be written directly');

select pg_temp.act_as('a1');
select lives_ok($$ select public.add_department(null::smallint, '  T62   Hub ') $$, 'A university-wide admin adds one');
select is((select count(*)::int from public.departments where name = 'T62 Hub' and institute_id is null), 1, 'It has no institute');
select is((select id from public.add_department(null::smallint, 't62 hub')), pg_temp.dept('T62 Hub'), 'The same name is not added twice');
select throws_ok($$ select public.add_department(null::smallint, 'x') $$, '22023', 'invalid_department', 'The name is still checked');
select throws_ok($$ select public.add_department(32000::smallint, 'T62 Nowhere') $$, '22023', 'invalid_department', 'So is the institute');
select pg_temp.act_as('50');
select lives_ok($$ select public.add_department(null::smallint, 'T62 Lab') $$, 'The super admin adds one');
select lives_ok($$ select public.add_department(2::smallint, 'T62 Lab') $$, 'An institute may use the same name');
select is((select count(*)::int from public.departments where name = 'T62 Lab'), 2, 'They are two departments');
reset role;
select throws_ok($$ insert into public.departments (institute_id, name) values (null, 'T62 Hub') $$, '23505', null,
  'Two university departments cannot share a name');
select throws_ok($$ insert into public.departments (institute_id, name) values (1, 'T62 Alpha') $$, '23505', null,
  'Nor two of one institute');

-- ---------------------------------------------------------------------------
-- Who is admin of it
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act_as('50');
select lives_ok($$ select public.grant_admin(pg_temp.id('c1'), null, pg_temp.dept('T62 Hub')) $$, 'The super admin names its admin');
select lives_ok($$ select public.grant_admin(pg_temp.id('c3'), null, pg_temp.dept('T62 Hub')) $$, 'And a second one');
select is((select string_agg(scope_name || ':' || coalesce(institute_id::text, 'none'), ',') from public.list_admins() where user_id = pg_temp.id('c1')),
  'T62 Hub:none', 'The list of admins shows the department');
select pg_temp.act_as('c1');
select is((select string_agg(role || '|' || scope_type || '|' || scope_name, ',') from public.my_roles()), 'admin|department|T62 Hub',
  'Its admin has the department role');
select ok(public.is_scope_admin(null::smallint, pg_temp.dept('T62 Hub')), 'And is admin of the department');
select ok(not public.is_scope_admin(null::smallint, null::smallint), 'But not of the university');
select ok(not public.is_scope_admin(1::smallint, pg_temp.dept('T62 Alpha')), 'Nor of an institute or its departments');
select is((select count(*)::int from public.my_admin_institutes()), 0, 'And has no institute');
select pg_temp.act_as('c2');
select ok(not public.is_scope_admin(null::smallint, pg_temp.dept('T62 Hub')), 'An institute admin is not admin of it');
select ok(pg_temp.dept('T62 Hub') is not null and pg_temp.dept('T62 Hub') not in (select public.my_admin_departments()), 'It is not in their list');
select ok(pg_temp.dept('T62 Beta') in (select public.my_admin_departments()), 'Their own departments are');
select pg_temp.act_as('a1');
select ok(public.is_scope_admin(null::smallint, pg_temp.dept('T62 Hub')), 'A university-wide admin is');
select pg_temp.act_as('01');
select is((select count(*)::int from public.departments where name = 'T62 Hub'), 1, 'Everyone can see the department');

-- ---------------------------------------------------------------------------
-- Clubs of the department
-- ---------------------------------------------------------------------------
select throws_ok($$ select pg_temp.new_club('T62 Swift', '01', pg_temp.dept('T62 Hub')) $$, '42501', 'not_scope_admin', 'A student cannot add a club to it');
select pg_temp.act_as('c2');
select throws_ok($$ select pg_temp.new_club('T62 Swift', '01', pg_temp.dept('T62 Hub')) $$, '42501', 'not_scope_admin', 'Nor an institute admin');
select pg_temp.act_as('c4');
select throws_ok($$ select pg_temp.new_club('T62 Swift', '01', pg_temp.dept('T62 Hub')) $$, '42501', 'not_scope_admin', 'Nor the admin of another department');
select lives_ok($$ select pg_temp.new_club('T62 Other', '21', pg_temp.dept('T62 Alpha')) $$, 'Who adds one to their own');
select pg_temp.act_as('c1');
select lives_ok($$ select pg_temp.new_club('T62 Swift', '01', pg_temp.dept('T62 Hub')) $$, 'Its admin adds a club');
select throws_ok($$ select public.set_club_department(pg_temp.club('T62 Other'), pg_temp.dept('T62 Hub')) $$, '42501', 'not_admin',
  'Its admin cannot take a club from an institute');
select pg_temp.act_as('c2');
select throws_ok($$ select public.set_club_department(pg_temp.club('T62 Other'), pg_temp.dept('T62 Hub')) $$, '42501', 'not_admin',
  'An institute admin cannot move a club into it');
select throws_ok($$ select public.set_club_department(pg_temp.club('T62 Swift'), pg_temp.dept('T62 Alpha')) $$, '42501', 'not_admin',
  'Nor take one out of it');

-- ---------------------------------------------------------------------------
-- Adding members by number
-- ---------------------------------------------------------------------------
select pg_temp.act_as('03');
select throws_ok($$ select pg_temp.add('25UG620003') $$, '42501', 'not_club_team', 'A student cannot add anyone, also not themself');
select pg_temp.act_as('21');
select throws_ok($$ select pg_temp.add('25UG620003') $$, '42501', 'not_club_team', 'Nor another club''s team');
select throws_ok($$ select pg_temp.add('25UG999999') $$, '42501', 'not_club_team', 'Who does not learn whether a number exists');
select pg_temp.act_as('f1');
select throws_ok($$ select pg_temp.add('25UG620003') $$, '42501', 'not_club_team', 'Nor faculty');
select pg_temp.act_as('c2');
select throws_ok($$ select pg_temp.add('25UG620003') $$, '42501', 'not_club_team', 'Nor an institute admin, for a university department');
select throws_ok($$ select * from public.club_people(pg_temp.club('T62 Swift')) $$, '42501', 'not_club_team', 'Who cannot list its people');
select pg_temp.act_as('c4');
select throws_ok($$ select pg_temp.add('25UG620003') $$, '42501', 'not_club_team', 'Nor the admin of another department');

select pg_temp.act_as('01');
select is(pg_temp.add(' 25ug 620002 '), jsonb_build_object('user_id', pg_temp.id('02'), 'full_name', 'Person 02',
  'id_ending', '0002', 'already', false), 'The team adds a student by number and sees only the name and last 4');
select is(pg_temp.place('T62 Swift', '02'), 'member', 'They are a member, not on the team');
select is(pg_temp.log_count('club_member_added', '02'), 1, 'It is logged');
select is(pg_temp.told('02', 'club_member'), 1, 'And the person is told');
select is(pg_temp.add('25UG620002') ->> 'already', 'true', 'Adding again changes nothing');
select is(pg_temp.log_count('club_member_added', '02') + pg_temp.told('02', 'club_member'), 2, 'And is not logged or told again');
select is(pg_temp.add('emp62f1') ->> 'user_id', pg_temp.id('f1')::text, 'A staff number works');
select throws_ok($$ select pg_temp.add('25UG999999') $$, '22023', 'person_not_found', 'An unknown number is refused');
select throws_ok($$ select pg_temp.add('25UG6200') $$, '22023', 'person_not_found', 'So is a part of a number');
select throws_ok($$ select pg_temp.add('25UG6200%') $$, '22023', 'person_not_found', 'And a pattern');
select throws_ok($$ select pg_temp.add('') $$, '22023', 'person_not_found', 'And nothing');
select throws_ok($$ select pg_temp.add(null) $$, '22023', 'person_not_found', 'And null');
select throws_ok($$ select pg_temp.add('Person 03') $$, '22023', 'person_not_found', 'And a name');
select throws_ok($$ select pg_temp.add('t62p03@paruluniversity.ac.in') $$, '22023', 'person_not_found', 'And an email');
select throws_ok($$ select pg_temp.add('25UG620014') $$, '22023', 'person_not_found', 'And someone who has not finished sign-up');
select throws_ok($$ select pg_temp.add('25UG620016') $$, '22023', 'person_not_verified', 'And an ID nobody has verified');
select is((select count(*)::int from public.club_members), 1, 'The team still reads only their own row of the table');

select pg_temp.act_as('02');
select throws_ok($$ select pg_temp.add('25UG620003') $$, '42501', 'not_club_team', 'A member who is not on the team cannot add');
select throws_ok($$ select pg_temp.drop_member('f1') $$, '42501', 'not_club_team', 'Nor remove');
select pg_temp.act_as('c1');
select lives_ok($$ select pg_temp.add('25UG620003') $$, 'The admin of the department adds a member');
select pg_temp.act_as('c3');
select lives_ok($$ select pg_temp.add('25UG620004') $$, 'So does the second admin');
select pg_temp.act_as('a1');
select lives_ok($$ select pg_temp.add('25UG620005') $$, 'And a university-wide admin');
select throws_ok($$ select public.add_club_member(gen_random_uuid(), '25UG620005') $$, '22023', 'club_not_open', 'A club that does not exist is not open');
reset role;
insert into public.clubs (name, department_id, lead_id, status) values ('T62 Waiting', pg_temp.dept('T62 Hub'), pg_temp.id('13'), 'pending');
set local role authenticated;
select throws_ok($$ select public.add_club_member(pg_temp.club('T62 Waiting'), '25UG620005') $$, '22023', 'club_not_open', 'Nor a club that is not approved');

-- ---------------------------------------------------------------------------
-- Team of 2 to 8
-- ---------------------------------------------------------------------------
select pg_temp.act_as('01');
select lives_ok($$ select pg_temp.add('25UG6200' || k) from unnest(array['06','07','08','09']) k $$, 'The club grows');
select lives_ok($$ select public.set_club_team(pg_temp.club('T62 Swift'), pg_temp.id('0' || g), true) from generate_series(2, 8) g $$,
  'The team grows to eight');
select is(pg_temp.team_size('T62 Swift'), 8, 'Eight people run the club');
select throws_ok($$ select public.set_club_team(pg_temp.club('T62 Swift'), pg_temp.id('09'), true) $$, '22023', 'club_team_full', 'A ninth person is refused');
select pg_temp.act_as('a1');
select throws_ok($$ select public.set_club_team(pg_temp.club('T62 Swift'), pg_temp.id('09'), true) $$, '22023', 'club_team_full', 'Also for an admin');

-- ---------------------------------------------------------------------------
-- Removing members
-- ---------------------------------------------------------------------------
select pg_temp.act_as('09');
select throws_ok($$ select pg_temp.drop_member('09') $$, '42501', 'not_club_team', 'A member leaves with leave_club, not this');
select pg_temp.act_as('21');
select throws_ok($$ select pg_temp.drop_member('09') $$, '42501', 'not_club_team', 'Another club''s team cannot remove');
select pg_temp.act_as('c2');
select throws_ok($$ select pg_temp.drop_member('09') $$, '42501', 'not_club_team', 'Nor an institute admin');
select pg_temp.act_as('01');
select lives_ok($$ select pg_temp.drop_member('09') $$, 'The team removes a member');
select is(pg_temp.place('T62 Swift', '09'), 'none', 'They are out of the club');
select is(pg_temp.log_count('club_member_removed', '09'), 1, 'It is logged');
select is(pg_temp.told('09', 'club_member'), 2, 'And the person is told');
select throws_ok($$ select pg_temp.drop_member('09') $$, '22023', 'not_club_member', 'Someone who is not in the club is refused');
select is(pg_temp.role_of('08'), 'club_lead', 'A team member is a host');
select lives_ok($$ select pg_temp.drop_member('08') $$, 'The team removes one of its own');
select is(pg_temp.role_of('08'), 'student', 'Who is no longer a host');
select throws_ok($$ select pg_temp.drop_member('01') $$, '22023', 'club_lead_stays', 'The lead cannot be removed, not by themself');
select pg_temp.act_as('02');
select throws_ok($$ select pg_temp.drop_member('01') $$, '22023', 'club_lead_stays', 'Nor by the rest of the team');
select pg_temp.act_as('a1');
select throws_ok($$ select pg_temp.drop_member('01') $$, '22023', 'club_lead_stays', 'Nor by an admin');

select pg_temp.act_as('01');
select lives_ok($$ select pg_temp.drop_member('0' || g) from generate_series(3, 7) g $$, 'The team shrinks to two');
select throws_ok($$ select pg_temp.drop_member('02') $$, '22023', 'club_team_too_small', 'The team cannot go below two');
select pg_temp.act_as('c1');
select lives_ok($$ select public.set_club_team(pg_temp.club('T62 Swift'), pg_temp.id('01'), false) $$, 'An admin can hand the club over');
select throws_ok($$ select pg_temp.drop_member('02') $$, '22023', 'club_team_too_small', 'But the last team member cannot be removed');
select throws_ok($$ select public.set_club_team(pg_temp.club('T62 Swift'), pg_temp.id('02'), false) $$, '22023', 'club_team_too_small',
  'Nor taken off the team');
select throws_ok($$ select pg_temp.drop_member('01') $$, '22023', 'club_lead_stays', 'The lead stays a member after a handover');
select lives_ok($$ select public.set_club_team(pg_temp.club('T62 Swift'), pg_temp.id('01'), true) $$, 'And can come back');

-- Nobody is held on a team they were put on: only the lead has to keep the team at two.
select pg_temp.act_as('21');
select lives_ok($$ select pg_temp.add_other('25UG620011') $$, 'A lone lead adds a student by number');
select lives_ok($$ select public.set_club_team(pg_temp.club('T62 Other'), pg_temp.id('11'), true) $$, 'And puts them on the team');
select is(pg_temp.team_size('T62 Other') || '|' || pg_temp.role_of('11'), '2|club_lead', 'The team is two and the student is a host');
select throws_ok($$ select public.leave_club(pg_temp.club('T62 Other')) $$, '22023', 'club_team_too_small', 'The lead cannot leave a team of two');
select pg_temp.act_as('11');
select lives_ok($$ select public.leave_club(pg_temp.club('T62 Other')) $$, 'The student can');
select is(pg_temp.place('T62 Other', '11') || '|' || pg_temp.role_of('11'), 'none|student', 'They are out of the club and no longer a host');
select pg_temp.act_as('21');
select throws_ok($$ select public.leave_club(pg_temp.club('T62 Other')) $$, '22023', 'club_team_too_small', 'The lead cannot leave alone either');

-- At most 50 people a day are added to one club by its team, so numbers cannot be tried one by one.
reset role;
insert into public.change_log (action, subject, target_id, created_at)
select 'club_member_added', 'T62 Other', pg_temp.club('T62 Other'), now() - interval '25 hours' from generate_series(1, 60);
set local role authenticated;
select lives_ok($$ select pg_temp.add_other('25UG620012') $$, 'Additions of more than 24 hours ago do not count');
reset role;
-- 11 and 12 were added above, so this makes 49 today.
insert into public.change_log (action, subject, target_id)
select 'club_member_added', 'T62 Other', pg_temp.club('T62 Other') from generate_series(1, 47);
set local role authenticated;
select lives_ok($$ select pg_temp.add_other('25UG620010') $$, 'The 50th of the day is added');
select throws_ok($$ select pg_temp.add_other('25UG620013') $$, '22023', 'club_add_limit', 'The 51st is refused');
select is(pg_temp.place('T62 Other', '13'), 'none', 'And not added');
select throws_ok($$ select pg_temp.add_other('25UG620010') $$, '22023', 'club_add_limit', 'Someone who is already a member is not looked up either');
select throws_ok($$ select pg_temp.add_other('25UG999999') $$, '22023', 'club_add_limit', 'Nor is an unknown number');
select pg_temp.act_as('03');
select throws_ok($$ select pg_temp.add_other('25UG620013') $$, '42501', 'not_club_team', 'A student learns nothing about the limit');
select pg_temp.act_as('c4');
select is(pg_temp.add_other('25UG620013') ->> 'already', 'false', 'The admin of the department is not limited');
select pg_temp.act_as('c2');
select is(pg_temp.add_other('25UG620009') ->> 'already', 'false', 'Nor the admin of its institute');
select pg_temp.act_as('a1');
select is(pg_temp.add_other('25UG620008') ->> 'already', 'false', 'Nor a university-wide admin');
select pg_temp.act_as('01');
select is(pg_temp.add('25UG620009') ->> 'already', 'false', 'Another club has its own limit');

-- ---------------------------------------------------------------------------
-- Events in the department
-- ---------------------------------------------------------------------------
select pg_temp.act_as('c1');
select pg_temp.draft('e1', jsonb_build_object('department_id', pg_temp.dept('T62 Hub'),
  'starts_at', now() - interval '30 minutes', 'ends_at', now() + interval '1 hour'));
select is(pg_temp.submit('e1'), 'published', 'Its admin publishes in it at once');
select is(pg_temp.event_state('e1'), 'published|true|none', 'The event belongs to the department and to no institute');
select pg_temp.act_as('c3');
select pg_temp.draft('e2', jsonb_build_object('department_id', pg_temp.dept('T62 Hub')));
select is(pg_temp.submit('e2'), 'published', 'So does the second admin');
select pg_temp.act_as('c2');
select pg_temp.draft('e3', jsonb_build_object('department_id', pg_temp.dept('T62 Hub')));
select is(pg_temp.submit('e3'), 'pending', 'An institute admin has to wait');
select pg_temp.act_as('c4');
select pg_temp.draft('e4', jsonb_build_object('department_id', pg_temp.dept('T62 Hub')));
select is(pg_temp.submit('e4'), 'pending', 'So does the admin of another department');

select pg_temp.act_as('02');
select pg_temp.draft('e5', jsonb_build_object('club_id', pg_temp.club('T62 Swift')));
select is(pg_temp.submit('e5'), 'pending', 'A club event waits for approval');
select is(pg_temp.event_state('e5'), 'pending|true|none', 'In the department of the club');
select is(pg_temp.told('c2', 'request'), 0, 'An institute admin is not asked');
select ok(pg_temp.told('c1', 'request') > 0, 'The admin of the department is');
select pg_temp.act_as('c2');
select is((select count(*)::int from public.review_queue() where id in (pg_temp.id('e4'), pg_temp.id('e5'))), 0, 'An institute admin does not see the requests');
select throws_ok($$ select public.decide_request('event', pg_temp.id('e5'), true) $$, '42501', 'not_your_request', 'Nor decides them');
select pg_temp.act_as('c4');
select throws_ok($$ select public.decide_request('event', pg_temp.id('e5'), true) $$, '42501', 'not_your_request', 'Nor the admin of another department');
select pg_temp.act_as('c1');
select is((select string_agg(distinct department, ',') from public.review_queue() where id in (pg_temp.id('e4'), pg_temp.id('e5'))), 'T62 Hub',
  'Its admin sees them with the department name');
select lives_ok($$ select public.decide_request('event', pg_temp.id('e5'), true) $$, 'And approves the club event');
select is(pg_temp.event_state('e5'), 'published|true|none', 'It is live');
select lives_ok($$ select public.decide_request('club', pg_temp.club('T62 Waiting'), true) $$, 'And approves a club request');

-- Registrations and points.
reset role;
update public.profiles set home_department_id = pg_temp.dept('T62 Alpha') where id = pg_temp.id('10');
insert into public.registrations (event_id, user_id) values (pg_temp.id('e5'), pg_temp.id('10')), (pg_temp.id('e1'), pg_temp.id('10'));
insert into public.attendance (registration_id, mode, scanned_by)
select id, 'scan', pg_temp.id('c1') from public.registrations where event_id = pg_temp.id('e1');
update public.events set status = 'completed' where id = pg_temp.id('e1');
select public.award_event_points(pg_temp.id('e1'));
select is((select points || '|' || institute_id || '|' || (department_id = pg_temp.dept('T62 Alpha')) from public.point_awards
           where event_id = pg_temp.id('e1') and user_id = pg_temp.id('10')), '10|1|true',
  'Attendance earns points for the student''s own institute and department');
set local role authenticated;
select pg_temp.act_as('c1');
select is((select full_name || '|' || department from public.event_registrations(pg_temp.id('e5'))), 'Person 10|T62 Alpha',
  'The admin of the department reads the registration list');
select pg_temp.act_as('c2');
select throws_ok($$ select * from public.event_registrations(pg_temp.id('e5')) $$, '42501', 'not_event_organizer', 'An institute admin does not');
select ok(not public.can_see_registrations(pg_temp.id('e5')), 'Not in any list');

-- ---------------------------------------------------------------------------
-- Sign-up: a student belongs to an institute
-- ---------------------------------------------------------------------------
select pg_temp.act_as('15');
select throws_ok($$ select public.complete_signup(pg_temp.signup(pg_temp.dept('T62 Hub'), 1)) $$, '22023', 'invalid_department',
  'A student cannot choose a university department as their own');
reset role;
delete from public.departments where institute_id = 3;
set local role authenticated;
select lives_ok($$ select public.complete_signup(pg_temp.signup(null, 3)) $$, 'An institute without departments still asks for none');
select is(public.signup_missing_fields(), '{}'::text[], 'And nothing is reported missing');
reset role;
update public.profiles set home_department_id = pg_temp.dept('T62 Hub') where id = pg_temp.id('15');
select is((select home_department_id from public.profiles where id = pg_temp.id('15')), null, 'It never becomes a home department');

-- ---------------------------------------------------------------------------
-- An admin whose role was removed, and signed-out users
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act_as('50');
select public.revoke_admin(pg_temp.scope_id('c3'));
select pg_temp.act_as('c3');
select ok(not public.is_scope_admin(null::smallint, pg_temp.dept('T62 Hub')), 'A removed admin is no longer admin');
select throws_ok($$ select pg_temp.add('25UG620003') $$, '42501', 'not_club_team', 'They cannot add a member');
select throws_ok($$ select pg_temp.drop_member('f1') $$, '42501', 'not_club_team', 'Nor remove one');
select throws_ok($$ select pg_temp.new_club('T62 Late', '11', pg_temp.dept('T62 Hub')) $$, '42501', 'not_scope_admin', 'Nor add a club');
select throws_ok($$ select public.decide_request('event', pg_temp.id('e4'), true) $$, '42501', 'not_reviewer', 'Nor decide an event');
select pg_temp.draft('e6', jsonb_build_object('department_id', pg_temp.dept('T62 Hub')));
select is(pg_temp.submit('e6'), 'pending', 'Nor publish at once');
select is((public.update_event(pg_temp.id('e2'), pg_temp.ev('T62 renamed'))).status::text, 'pending', 'A new name for their live event needs approval');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.departments where name = 'T62 Hub'), 1, 'Signed-out users can read the department');
select throws_ok($$ select public.add_department(null::smallint, 'T62 Anon') $$, '42501', null, 'But not add one');
select throws_ok($$ select public.add_club_member('00000000-0000-0000-0000-0000000000e2', '25UG620003') $$, '42501', null, 'Nor add a member');
select throws_ok($$ select public.remove_club_member('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-000000000003') $$,
  '42501', null, 'Nor remove one');
reset role;
select is((select bool_or(has_function_privilege('anon', p.oid, 'execute')) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('add_department', 'set_club_team', 'add_club_member', 'remove_club_member')), false,
  'None of the changed functions is open to signed-out users');

select * from finish();
rollback;
