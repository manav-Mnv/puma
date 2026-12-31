-- T47 (ADR-021): admin scopes, event roles, approval by level, drafts, helper limit.
begin;
create extension if not exists pgtap with schema extensions;
select plan(94);

-- People: 01..07 students, 08 unverified, c1 (Alpha admin), c2 (Beta admin), c3 (institute 1 admin),
-- a1 old admin, 50 super admin, f1 faculty.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid, 't47p' || k || '@paruluniversity.ac.in', now(), jsonb_build_object('name', 'Person ' || k)
from unnest(array['01','02','03','04','05','06','07','c1','c2','c3','a1','50','f1']) k;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000008', 't47outside@gmail.com', now(), '{"name":"Outside"}');
insert into public.departments (institute_id, name) values (1, 'Alpha'), (1, 'Beta'), (2, 'Gamma');
update public.profiles
set student_id = '25UG0000' || right(id::text, 2), institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9876543210', personal_email = 'x' || right(id::text, 2) || '@gmail.com',
    residence = 'hosteller', consent_at = now(), onboarded_at = now()
where right(id::text, 2) ~ '^0[1-7]$';

-- Eleven more students for the helper limit.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000001' || lpad(g::text, 2, '0'))::uuid,
       't47cap' || g || '@paruluniversity.ac.in', now(), '{"name":"Cap Student"}'
from generate_series(1, 13) g;
update public.profiles
set student_id = '25UG3000' || right(id::text, 2), institute_id = 1, consent_at = now(), onboarded_at = now()
where parul_email like 't47cap%';

create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || k, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.pid(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || k)::uuid $$;
create function pg_temp.dept(n text) returns smallint language sql security definer as $$ select id from public.departments where name = n $$;
create function pg_temp.event(n text) returns uuid language sql security definer as $$ select id from public.events where title = n $$;
create function pg_temp.club(n text) returns uuid language sql security definer as $$ select id from public.clubs where name = n $$;
create function pg_temp.role_of(k text) returns text language sql security definer as $$ select role::text from public.profiles where id = pg_temp.pid(k) $$;
create function pg_temp.status_of(n text) returns text language sql security definer as $$ select status::text from public.events where title = n $$;
create function pg_temp.scopes_of(k text) returns text language sql security definer as $$
  select coalesce(string_agg(coalesce(d.name, 'institute ' || s.institute_id), ',' order by s.id), '')
  from public.admin_scopes s left join public.departments d on d.id = s.department_id
  where s.user_id = pg_temp.pid(k);
$$;
create function pg_temp.scope_id(k text) returns bigint language sql security definer as $$
  select min(id) from public.admin_scopes where user_id = pg_temp.pid(k);
$$;
create function pg_temp.alerted(t text) returns text language sql security definer as $$
  select string_agg(right(user_id::text, 2), ',' order by user_id) from public.notifications where kind = 'request' and body = t;
$$;
create function pg_temp.log_count(a text) returns int language sql security definer as $$ select count(*)::int from public.change_log where action = a $$;
create function pg_temp.ev(t text, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('title', t, 'venue', 'Lab 1', 'starts_at', now() + interval '1 day',
    'ends_at', now() + interval '1 day 2 hours') || extra;
$$;

update public.profiles set role = 'super_admin' where id = pg_temp.pid('50');
update public.profiles set role = 'admin' where id = pg_temp.pid('a1');
update public.profiles set role = 'faculty' where id = pg_temp.pid('f1');

-- ---------------------------------------------------------------------------
-- The old ways of making an approver create and remove scopes
-- ---------------------------------------------------------------------------
update public.profiles set role = 'ad', department_id = pg_temp.dept('Alpha') where id = pg_temp.pid('c1');
select is(pg_temp.scopes_of('c1'), 'Alpha', 'A direct profile update creates the scope');

set local role authenticated;
select pg_temp.act_as('a1');
select lives_ok($$ select public.set_role(pg_temp.pid('c2'), 'ad', pg_temp.dept('Gamma')) $$, 'Old set_role still makes an approver');
select is(pg_temp.scopes_of('c2'), 'Gamma', 'set_role creates the scope');
select public.set_role(pg_temp.pid('c2'), 'ad', pg_temp.dept('Beta'));
select is(pg_temp.scopes_of('c2'), 'Beta', 'Changing the department moves the scope');
select public.set_role(pg_temp.pid('c2'), 'faculty');
select is(pg_temp.scopes_of('c2'), '', 'Demotion removes every scope');
select public.set_role(pg_temp.pid('c2'), 'ad', pg_temp.dept('Beta'));

-- ---------------------------------------------------------------------------
-- Only the Super Admin gives admin rights
-- ---------------------------------------------------------------------------
select pg_temp.act_as('01');
select throws_ok($$ select public.grant_admin(pg_temp.pid('01'), 1::smallint) $$, '42501', 'not_super_admin', 'A student cannot grant');
select pg_temp.act_as('c1');
select throws_ok($$ select public.grant_admin(pg_temp.pid('c1'), 1::smallint) $$, '42501', 'not_super_admin', 'A department admin cannot grant');
select pg_temp.act_as('a1');
select throws_ok($$ select public.grant_admin(pg_temp.pid('c3'), 1::smallint) $$, '42501', 'not_super_admin', 'An old admin cannot grant');
select pg_temp.act_as('50');
select throws_ok($$ select public.grant_admin(pg_temp.pid('c3'), 1::smallint, pg_temp.dept('Alpha')) $$, '22023', 'scope_required', 'Not two scopes');
select throws_ok($$ select public.grant_admin(pg_temp.pid('c3')) $$, '22023', 'scope_required', 'Not zero scopes');
select throws_ok($$ select public.grant_admin(pg_temp.pid('08'), 1::smallint) $$, '22023', 'staff_requires_parul_email', 'Needs a verified Parul email');
select lives_ok($$ select public.grant_admin(pg_temp.pid('c3'), 1::smallint) $$, 'Super Admin grants an institute');
select is(public.grant_admin(pg_temp.pid('c3'), 1::smallint), pg_temp.scope_id('c3'), 'Granting twice returns the same scope');
select is(pg_temp.role_of('c3'), 'ad', 'The role mirrors the scope');
select is((select count(*)::int from public.list_admins()), 3, 'Super Admin lists the admins');
select is((select count(*)::int from public.admin_scopes), 3, 'Super Admin reads every scope');

-- admin_scopes is read-only for clients
select pg_temp.act_as('01');
select throws_ok($$ select * from public.list_admins() $$, '42501', 'not_super_admin', 'A student cannot list admins');
select is((select count(*)::int from public.admin_scopes), 0, 'A student reads no scopes');
select throws_ok($$ insert into public.admin_scopes (user_id, institute_id) values (pg_temp.pid('01'), 1) $$, '42501', null, 'A student cannot insert a scope');
select pg_temp.act_as('c1');
select is((select count(*)::int from public.admin_scopes), 1, 'An admin reads only their own scope');
select throws_ok($$ delete from public.admin_scopes $$, '42501', null, 'An admin cannot delete scopes');
select is((select array_agg(x order by x) from public.my_admin_departments() x), array[pg_temp.dept('Alpha')], 'A department admin has one department');
select pg_temp.act_as('c3');
select is((select array_agg(x order by x) from public.my_admin_departments() x), array[pg_temp.dept('Alpha'), pg_temp.dept('Beta')],
  'An institute admin has its departments and no others');

-- ---------------------------------------------------------------------------
-- Clubs
-- ---------------------------------------------------------------------------
select pg_temp.act_as('01');
select throws_ok($$ select public.create_club(jsonb_build_object('name', 'Nope Club', 'lead', '25UG000004', 'institute_id', 1)) $$,
  '42501', 'not_scope_admin', 'A student cannot create a club');
select pg_temp.act_as('c1');
select throws_ok($$ select public.create_club(jsonb_build_object('name', 'Nope Club', 'lead', '25UG000004', 'institute_id', 1)) $$,
  '42501', 'not_scope_admin', 'A department admin cannot create an institute club');
select pg_temp.act_as('c3');
select throws_ok($$ select public.create_club(jsonb_build_object('name', 'Nope Club', 'lead', '25UG000004')) $$,
  '42501', 'not_scope_admin', 'An institute admin cannot create a university club');
select lives_ok($$ select public.create_club(jsonb_build_object('name', 'Inst Club', 'lead', '25UG000004', 'institute_id', 1)) $$,
  'An institute admin creates an institute club');

reset role;
insert into public.club_members (club_id, user_id, is_team) values (pg_temp.club('Inst Club'), pg_temp.pid('05'), true);
insert into public.clubs (name, description, department_id, lead_id, status)
values ('Alpha Club', 'x', pg_temp.dept('Alpha'), pg_temp.pid('02'), 'approved');
insert into public.club_members (club_id, user_id, is_team)
values (pg_temp.club('Alpha Club'), pg_temp.pid('02'), true), (pg_temp.club('Alpha Club'), pg_temp.pid('03'), true);
set local role authenticated;

-- ---------------------------------------------------------------------------
-- Approval by level
-- ---------------------------------------------------------------------------
select pg_temp.act_as('02');
select public.create_event_draft(pg_temp.ev('Alpha Meet', jsonb_build_object('club_id', pg_temp.club('Alpha Club'))));
select public.submit_event(pg_temp.event('Alpha Meet'));
select pg_temp.act_as('04');
select is((public.create_event_draft(pg_temp.ev('Inst Meet', jsonb_build_object('club_id', pg_temp.club('Inst Club'))))).institute_id,
  1::smallint, 'An institute club event belongs to the institute');
select public.submit_event(pg_temp.event('Inst Meet'));
select pg_temp.act_as('f1');
select public.create_event_draft(pg_temp.ev('Uni Talk'));
select public.submit_event(pg_temp.event('Uni Talk'));

select is(pg_temp.alerted('Alpha Meet'), 'c1', 'A department event alerts the department admin only');
select is(pg_temp.alerted('Inst Meet'), 'c3', 'An institute event alerts the institute admin');
select is(pg_temp.alerted('Uni Talk'), '50', 'A university event alerts the Super Admin only');

select pg_temp.act_as('c1');
select results_eq($$ select title from public.review_queue() order by title $$, $$ values ('Alpha Meet') $$, 'Department admin queue');
select is(public.can_review_event(pg_temp.event('Inst Meet')), false, 'A department admin cannot approve an institute event');
select is(public.review_event(pg_temp.event('Alpha Meet')) ->> 'title', 'Alpha Meet', 'The approver reads the waiting event');
select is(public.review_event(pg_temp.event('Alpha Meet')) ? 'checkin_code', false, 'The check-in secret is not sent');
select pg_temp.act_as('c2');
select is_empty($$ select * from public.review_queue() $$, 'Another department sees nothing');
select throws_ok($$ select public.decide_request('event', pg_temp.event('Alpha Meet'), true) $$,
  '42501', 'not_your_request', 'Another department cannot decide');
select throws_ok($$ select public.review_event(pg_temp.event('Alpha Meet')) $$, '42501', 'not_your_request', 'Nor read it');
select pg_temp.act_as('c3');
select results_eq($$ select title from public.review_queue() order by title $$, $$ values ('Alpha Meet'), ('Inst Meet') $$,
  'An institute admin sees the institute and its departments');
select is(public.can_review_event(pg_temp.event('Uni Talk')), false, 'An institute admin cannot approve a university event');
select pg_temp.act_as('a1');
select throws_ok($$ select public.decide_request('event', pg_temp.event('Uni Talk'), true) $$,
  '42501', 'not_your_request', 'The old admin role cannot approve a university event');
select pg_temp.act_as('50');
select lives_ok($$ select public.decide_request('event', pg_temp.event('Uni Talk'), true) $$, 'The Super Admin approves it');

-- Own requests
-- Since ADR-025 this event would be published on submit, so the waiting one is made directly.
reset role;
insert into public.events (title, venue, starts_at, ends_at, department_id, creator_id, creator_role, status)
values ('Own Talk', 'Lab 1', now() + interval '1 day', now() + interval '1 day 2 hours', pg_temp.dept('Alpha'),
  pg_temp.pid('c1'), 'ad', 'pending');
set local role authenticated;
select pg_temp.act_as('c1');
select throws_ok($$ select public.decide_request('event', pg_temp.event('Own Talk'), true) $$,
  '42501', 'not_your_request', 'The creator cannot approve their own event');
reset role;
insert into public.club_members (club_id, user_id, is_team) values (pg_temp.club('Alpha Club'), pg_temp.pid('c1'), true);
set local role authenticated;
select is(public.can_review_event(pg_temp.event('Alpha Meet')), false, 'The club team cannot approve its own event');
reset role;
delete from public.club_members where user_id = pg_temp.pid('c1');
insert into public.event_helpers (event_id, user_id, added_by, role)
values (pg_temp.event('Alpha Meet'), pg_temp.pid('c1'), pg_temp.pid('02'), 'event_admin');
set local role authenticated;
select is(public.can_review_event(pg_temp.event('Alpha Meet')), false, 'An event admin cannot approve that event');
select pg_temp.act_as('50');
select public.create_event_draft(pg_temp.ev('Super Talk'));
select public.submit_event(pg_temp.event('Super Talk'));
select lives_ok($$ select public.decide_request('event', pg_temp.event('Super Talk'), true) $$, 'The Super Admin may approve their own');
select is(pg_temp.log_count('self_approved'), 1, 'Self approval is logged');

-- ---------------------------------------------------------------------------
-- Drafts
-- ---------------------------------------------------------------------------
select pg_temp.act_as('f1');
select public.create_event_draft(pg_temp.ev('Redo Talk', jsonb_build_object(
  'id', '00000000-0000-0000-0000-0000000000d1', 'department_id', pg_temp.dept('Alpha'))));
select is((public.create_event_draft(pg_temp.ev('Redo Talk', '{"id":"00000000-0000-0000-0000-0000000000d1"}'))).id,
  '00000000-0000-0000-0000-0000000000d1'::uuid, 'A retry returns the same draft');
select pg_temp.act_as('01');
select is_empty($$ select id from public.event_feed where title = 'Redo Talk' $$, 'A student cannot see a draft');
select throws_ok($$ select public.submit_event('00000000-0000-0000-0000-0000000000d1') $$,
  '42501', 'not_event_organizer', 'A student cannot submit it');
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is_empty($$ select id from public.event_feed where title = 'Redo Talk' $$, 'Anon cannot see a draft');
select throws_ok($$ select * from public.my_roles() $$, '42501', null, 'Anon cannot call the role functions');
reset role;
set local role authenticated;
select pg_temp.act_as('f1');
select is((public.submit_event('00000000-0000-0000-0000-0000000000d1')).status::text, 'pending', 'Submit sends it for approval');
select is((public.submit_event('00000000-0000-0000-0000-0000000000d1')).status::text, 'pending', 'Submitting twice stays pending');
select pg_temp.act_as('c1');
select public.decide_request('event', '00000000-0000-0000-0000-0000000000d1', false, 'Fix the venue');
select is(pg_temp.status_of('Redo Talk'), 'rejected', 'It can be returned');
select pg_temp.act_as('f1');
select is((public.submit_event('00000000-0000-0000-0000-0000000000d1')).status::text, 'pending', 'And sent again');
select public.create_event_draft(pg_temp.ev('Thrown Draft'));
select public.cancel_event(pg_temp.event('Thrown Draft'));
select is(pg_temp.event('Thrown Draft'), null::uuid, 'Cancelling a draft removes it');
select is(pg_temp.log_count('event_draft_deleted'), 1, 'The removal is logged');

-- ---------------------------------------------------------------------------
-- Event team
-- ---------------------------------------------------------------------------
reset role;
insert into public.events (id, title, venue, starts_at, ends_at, department_id, creator_id, creator_role, status, is_verified)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid, t, 'Lab 1', now() - interval '30 minutes', now() + interval '1 hour',
       pg_temp.dept('Alpha'), pg_temp.pid('f1'), 'faculty', s::public.event_status, true
from (values ('e1', 'Live Event', 'published'), ('e2', 'Other Event', 'published'),
             ('e3', 'Old Event', 'completed'), ('e4', 'Cap Event', 'published')) v(k, t, s);
insert into public.registrations (event_id, user_id, ticket_code) values
  (pg_temp.event('Live Event'), pg_temp.pid('01'), 'rolesticket1'),
  (pg_temp.event('Live Event'), pg_temp.pid('07'), 'rolesticket2');
set local role authenticated;

select pg_temp.act_as('f1');
select lives_ok($$ select public.set_event_role(pg_temp.event('Live Event'), '25UG000002', 'volunteer') $$, 'Organizer adds a volunteer');
select lives_ok($$ select public.set_event_role(pg_temp.event('Live Event'), 't47p03@paruluniversity.ac.in', 'coordinator') $$,
  'Organizer adds a coordinator by Parul email');
select public.set_event_role(pg_temp.event('Live Event'), '25UG000004', 'event_admin');
select throws_ok($$ select public.set_event_role(pg_temp.event('Live Event'), '25UG000005', 'volunteer', true) $$,
  '22023', 'team_lead_not_coordinator', 'Only a coordinator can be team lead');
select is((select count(*)::int from public.event_team(pg_temp.event('Live Event'))), 3, 'Organizer sees the team');

-- Volunteer
select pg_temp.act_as('02');
select is(
  (select jsonb_build_array(r ->> 'status', r ->> 'full_name', r -> 'student_id', r -> 'verification_status', r ? 'avatar_url')
   from (select public.check_in_by_ticket(pg_temp.event('Live Event'), 'rolesticket1') as r offset 0) x),
  '["ok", "Person 01", null, null, true]'::jsonb, 'A volunteer scan shows name and photo, no ID');
select throws_ok($$ select * from public.event_roster(pg_temp.event('Live Event')) $$, '42501', 'not_event_organizer', 'A volunteer cannot read the roster');
select throws_ok($$ select * from public.event_team(pg_temp.event('Live Event')) $$, '42501', 'not_event_organizer', 'A volunteer cannot read the team');

-- Coordinator
select pg_temp.act_as('03');
select is(public.check_in_by_ticket(pg_temp.event('Live Event'), 'rolesticket2') ->> 'student_id', '25UG000007', 'A coordinator scan shows the ID');
select is((select count(*)::int from public.event_roster(pg_temp.event('Live Event'))), 2, 'A coordinator reads the roster');
select throws_ok($$ select public.update_event(pg_temp.event('Live Event'), pg_temp.ev('Renamed')) $$,
  '42501', 'not_event_organizer', 'A coordinator cannot edit');
select throws_ok($$ select public.get_checkin_code(pg_temp.event('Live Event')) $$,
  '42501', 'not_event_organizer', 'A coordinator cannot show the projector code');
select throws_ok($$ select public.set_event_role(pg_temp.event('Live Event'), '25UG000005', 'volunteer') $$,
  '42501', 'not_event_organizer', 'A coordinator cannot add people');
select throws_ok($$ select public.remove_event_helper(pg_temp.event('Live Event'), pg_temp.pid('02')) $$,
  '42501', 'not_event_organizer', 'A coordinator cannot remove people');

-- Event admin
select pg_temp.act_as('04');
select lives_ok($$ select public.get_checkin_code(pg_temp.event('Live Event')) $$, 'An event admin runs that event');
select throws_ok($$ select public.update_event(pg_temp.event('Other Event'), pg_temp.ev('Renamed')) $$,
  '42501', 'not_event_organizer', 'An event admin has no rights on another event');

-- One person, many roles
select pg_temp.act_as('50');
select public.grant_admin(pg_temp.pid('06'), null::smallint, pg_temp.dept('Beta'));
reset role;
insert into public.club_members (club_id, user_id, is_team) values (pg_temp.club('Alpha Club'), pg_temp.pid('06'), true);
insert into public.event_helpers (event_id, user_id, added_by) values (pg_temp.event('Old Event'), pg_temp.pid('06'), pg_temp.pid('f1'));
set local role authenticated;
select pg_temp.act_as('f1');
select public.set_event_role(pg_temp.event('Other Event'), '25UG000006', 'volunteer');
select public.set_event_role(pg_temp.event('Live Event'), '25UG000006', 'coordinator', true);
select pg_temp.act_as('06');
select results_eq(
  $$ select role, scope_type, is_team_lead from public.my_roles() order by role $$,
  $$ values ('admin', 'department', false), ('club_admin', 'club', false), ('coordinator', 'event', true), ('volunteer', 'event', false) $$,
  'my_roles returns every role and leaves out the finished event');

-- ---------------------------------------------------------------------------
-- Helper limit
-- ---------------------------------------------------------------------------
select pg_temp.act_as('f1');
select lives_ok($$ select public.set_event_role(pg_temp.event('Cap Event'), '25UG3000' || lpad(g::text, 2, '0'), 'volunteer')
  from generate_series(1, 10) g $$, 'Ten helpers fit');
select throws_ok($$ select public.set_event_role(pg_temp.event('Cap Event'), '25UG300011', 'volunteer') $$,
  '22023', 'helper_limit_reached', 'The eleventh is refused');
select throws_ok($$ select public.add_event_helper(pg_temp.event('Cap Event'), '25UG300011') $$,
  '22023', 'helper_limit_reached', 'The old function refuses too');
select throws_ok($$ select public.set_event_helper_limit(pg_temp.event('Cap Event'), 12::smallint) $$,
  '42501', 'not_scope_admin', 'The organizer cannot raise the limit');
select pg_temp.act_as('c2');
select throws_ok($$ select public.set_event_helper_limit(pg_temp.event('Cap Event'), 12::smallint) $$,
  '42501', 'not_scope_admin', 'An admin of another department cannot');
select pg_temp.act_as('c1');
select throws_ok($$ select public.set_event_helper_limit(pg_temp.event('Cap Event'), 9::smallint) $$,
  '22023', 'invalid_helper_limit', 'The limit starts at ten');
select lives_ok($$ select public.set_event_helper_limit(pg_temp.event('Cap Event'), 12::smallint) $$, 'The scope admin raises it');
select pg_temp.act_as('f1');
select lives_ok($$ select public.set_event_role(pg_temp.event('Cap Event'), '25UG3000' || g, 'coordinator')
  from generate_series(11, 12) g $$, 'Two more fit');
select lives_ok($$ select public.set_event_role(pg_temp.event('Cap Event'), '25UG300013', 'event_admin') $$, 'An event admin does not count');
select is((select count(*)::int from public.event_helpers_list(pg_temp.event('Cap Event'))), 12, 'The old list leaves out event admins');
select pg_temp.act_as('c1');
select throws_ok($$ select public.set_event_helper_limit(pg_temp.event('Cap Event'), 10::smallint) $$,
  '22023', 'helper_limit_below_count', 'The limit cannot go below the team size');

-- ---------------------------------------------------------------------------
-- Taking admin rights away, and grants
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.revoke_admin(pg_temp.scope_id('c3')) $$, '42501', 'not_super_admin', 'Only the Super Admin revokes');
select pg_temp.act_as('50');
select public.revoke_admin(pg_temp.scope_id('c3'));
select is(pg_temp.scopes_of('c3') || '|' || pg_temp.role_of('c3'), '|student', 'The last scope gone, the person is a student again');
select public.revoke_admin(pg_temp.scope_id('06'));
select is(pg_temp.role_of('06'), 'club_lead', 'A club team member goes back to hosting');

reset role;
select is(
  (select count(*)::int from unnest(array[
    'public.my_admin_departments()', 'public.my_admin_institutes()', 'public.is_scope_admin(smallint, smallint)',
    'public.can_review_scope(smallint, smallint, uuid, uuid)', 'public.can_review_event(uuid)',
    'public.can_see_registrations(uuid)', 'public.my_roles()', 'public.grant_admin(uuid, smallint, smallint)',
    'public.revoke_admin(bigint)', 'public.list_admins()', 'public.create_club(jsonb)', 'public.create_event_draft(jsonb)',
    'public.submit_event(uuid)', 'public.review_event(uuid)', 'public.event_team(uuid)',
    'public.set_event_role(uuid, text, public.event_role, boolean)', 'public.set_event_helper_limit(uuid, smallint)'
  ]) f where has_function_privilege('anon', f, 'execute')),
  0, 'Anon can execute none of the new functions');

-- Review findings: faculty keeps faculty, and leaving a team does not allow self-approval.
set local role authenticated;
select pg_temp.act_as('50');
select public.grant_admin(pg_temp.pid('f1'), null, pg_temp.dept('Alpha'));
select public.revoke_admin(pg_temp.scope_id('f1'));
select is(pg_temp.role_of('f1'), 'faculty', 'Revoking admin gives faculty their role back');

reset role;
update public.profiles set role = 'ad', department_id = pg_temp.dept('Alpha') where id = pg_temp.pid('c1');
insert into public.events (title, venue, starts_at, ends_at, department_id, creator_id, creator_role, organizer_name, status)
values ('Stepped Out', 'Lab', now() + interval '1 day', now() + interval '1 day 1 hour', pg_temp.dept('Alpha'),
  pg_temp.pid('02'), 'student', 'x', 'pending');
insert into public.event_helpers (event_id, user_id, added_by, role)
values (pg_temp.event('Stepped Out'), pg_temp.pid('c1'), pg_temp.pid('02'), 'event_admin');
delete from public.event_helpers where event_id = pg_temp.event('Stepped Out');
set local role authenticated;
select pg_temp.act_as('c1');
select is(public.can_review_event(pg_temp.event('Stepped Out')), false, 'A former event admin cannot approve that event');
select pg_temp.act_as('50');
select is(public.can_review_event(pg_temp.event('Stepped Out')), true, 'The Super Admin still can');
reset role;

-- Second review.
reset role;
insert into public.admin_scopes (user_id, institute_id) values (pg_temp.pid('01'), 1) on conflict do nothing;
update public.profiles set role = 'admin' where id = pg_temp.pid('c3');
select pg_temp.act_as('c3');
select throws_ok($$ select public.set_role(pg_temp.pid('01'), 'student') $$, '42501', 'not_allowed_to_set_role',
  'An old admin cannot change an institute Admin');
insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, status, institute_id)
values ('Draft only', 'Hall', now() + interval '1 day', now() + interval '2 days', pg_temp.pid('02'), 'faculty', 'draft', 1);
select pg_temp.act_as('50');
select is(public.can_review_event(pg_temp.event('Draft only')), false, 'Nobody reviews a draft');

select * from finish();
rollback;
