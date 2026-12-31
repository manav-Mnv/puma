-- T68 (ADR-025): an area admin publishes in their own area at once, and names the event's organiser.
begin;
create extension if not exists pgtap with schema extensions;
select plan(100);

-- 01..04 and 06 verified students, 05 unverified student (Gmail),
-- c1 Alpha admin, c2 Beta admin, c3 institute 1 admin, c4 Alpha admin who loses it,
-- a1 university-wide admin, 50 super admin, f1 and f2 faculty.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid,
       't68p' || k || case when k = '05' then '@gmail.com' else '@paruluniversity.ac.in' end,
       now(), jsonb_build_object('name', 'Person ' || k)
from unnest(array['01','02','03','04','05','06','c1','c2','c3','c4','a1','50','f1','f2']) k;
insert into public.departments (institute_id, name) values (1, 'Alpha'), (1, 'Beta'), (2, 'Gamma');

update public.profiles
set student_id = '25UG6800' || right(id::text, 2), institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9876543210', personal_email = 't68x' || right(id::text, 2) || '@gmail.com',
    residence = 'hosteller', consent_at = now(), onboarded_at = now()
where right(id::text, 2) ~ '^0[1-6]$';
update public.profiles
set role = 'faculty', is_staff = true, staff_mis_id = 'EMP68' || upper(right(id::text, 2)), designation = 'Prof', institute_id = 1,
    phone = '9876543210', personal_email = 't68x' || right(id::text, 2) || '@gmail.com', consent_at = now(), onboarded_at = now()
where right(id::text, 2) in ('c1', 'c2', 'c3', 'c4', 'f1', 'f2');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-000000000050';

create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || k, 'role', 'authenticated')::text, true);
$$;
-- People and events share one id pattern: events are e1, e2, ...
create function pg_temp.id(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || k)::uuid $$;
create function pg_temp.dept(n text) returns smallint language sql security definer as $$ select id from public.departments where name = n $$;
create function pg_temp.club(n text) returns uuid language sql security definer as $$ select id from public.clubs where name = n $$;
create function pg_temp.scope_id(k text) returns bigint language sql security definer as $$
  select min(id) from public.admin_scopes where user_id = pg_temp.id(k);
$$;
-- status | verified | nobody decided it | counts for points
create function pg_temp.state(k text) returns text language sql security definer as $$
  select concat_ws('|', status::text, is_verified::text, (decided_by is null and decided_at is null)::text, approved_by_review::text)
  from public.events where id = pg_temp.id(k);
$$;
create function pg_temp.log_count(a text, k text) returns int language sql security definer as $$
  select count(*)::int from public.change_log where action = a and target_id = pg_temp.id(k);
$$;
create function pg_temp.role_on(e text, k text) returns text language sql security definer as $$
  select role::text from public.event_helpers where event_id = pg_temp.id(e) and user_id = pg_temp.id(k);
$$;
create function pg_temp.ev(t text, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('title', t, 'venue', 'Lab 1', 'starts_at', now() + interval '1 day',
    'ends_at', now() + interval '1 day 2 hours') || extra;
$$;
create function pg_temp.moved(t text) returns jsonb language sql as $$
  select jsonb_build_object('title', t, 'venue', 'Hall ' || t, 'starts_at', now() + interval '3 days',
    'ends_at', now() + interval '3 days 2 hours');
$$;
create function pg_temp.two_days(o int) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('starts_at', now() + make_interval(days => o + n),
    'ends_at', now() + make_interval(days => o + n) + interval '1 hour') order by n) from generate_series(0, 1) n;
$$;
create function pg_temp.draft(k text, extra jsonb default '{}') returns void language sql as $$
  select public.create_event_draft(pg_temp.ev('T68 ' || k, extra || jsonb_build_object('id', pg_temp.id(k))));
$$;
create function pg_temp.submit(k text) returns text language sql as $$
  select (public.submit_event(pg_temp.id(k))).status::text;
$$;

set local role authenticated;
select pg_temp.act_as('50');
select public.grant_admin(pg_temp.id('c1'), null, pg_temp.dept('Alpha'));
select public.grant_admin(pg_temp.id('c2'), null, pg_temp.dept('Beta'));
select public.grant_admin(pg_temp.id('c3'), 1::smallint);
select public.grant_admin(pg_temp.id('c4'), null, pg_temp.dept('Alpha'));

reset role;
insert into public.clubs (name, description, department_id, lead_id, status)
values ('T68 Club', 'x', pg_temp.dept('Alpha'), pg_temp.id('06'), 'approved');
insert into public.club_members (club_id, user_id, is_team)
values (pg_temp.club('T68 Club'), pg_temp.id('06'), true), (pg_temp.club('T68 Club'), pg_temp.id('c1'), true)
on conflict (club_id, user_id) do update set is_team = true;
set local role authenticated;

-- ---------------------------------------------------------------------------
-- Published at once
-- ---------------------------------------------------------------------------
select pg_temp.act_as('c1');
select pg_temp.draft('e1', jsonb_build_object('department_id', pg_temp.dept('Alpha')));
select is(pg_temp.submit('e1'), 'published', 'A department admin publishes in their own department');
select is(pg_temp.state('e1'), 'published|true|true|true', 'It is verified, undecided and counts for points');
select is(pg_temp.log_count('event_published_own_area', 'e1'), 1, 'It is logged');
select is(pg_temp.log_count('event_published', 'e1'), 0, 'And not logged a second time under the old name');
select is(pg_temp.submit('e1'), 'published', 'Submitting again returns the live event');
select is(pg_temp.log_count('event_published_own_area', 'e1'), 1, 'And does not log again');
select pg_temp.act_as('01');
select is((select count(*)::int from public.event_feed where id = pg_temp.id('e1')), 1, 'A student sees it at once');

select pg_temp.act_as('c3');
select pg_temp.draft('e2', jsonb_build_object('department_id', pg_temp.dept('Beta')));
select pg_temp.draft('e3', '{"institute_id": 1}');
select is(pg_temp.submit('e2'), 'published', 'An institute admin publishes in a department of the institute');
select is(pg_temp.submit('e3'), 'published', 'And for the institute itself');
select is(pg_temp.state('e3'), 'published|true|true|true', 'The institute event has the same state');

-- A returned event that people were already waiting for.
reset role;
insert into public.events (id, title, venue, starts_at, ends_at, department_id, creator_id, creator_role, status,
  remarks, decided_by, decided_at, seat_limit)
values (pg_temp.id('e4'), 'T68 e4', 'Lab 1', now() + interval '1 day', now() + interval '1 day 2 hours', pg_temp.dept('Alpha'),
  pg_temp.id('c1'), 'ad', 'rejected', 'Fix the venue', pg_temp.id('c3'), now(), 1);
insert into public.registrations (event_id, user_id, ticket_code, status)
values (pg_temp.id('e4'), pg_temp.id('03'), 't68ticket001', 'waiting');
set local role authenticated;
select pg_temp.act_as('c1');
select is(pg_temp.submit('e4'), 'published', 'A returned event is published when its area admin submits it');
select is(pg_temp.state('e4'), 'published|true|true|true', 'The old decision is cleared');
reset role;
select is((select remarks from public.events where id = pg_temp.id('e4')), null, 'So are the remarks');
select is((select status::text from public.registrations where event_id = pg_temp.id('e4')), 'registered',
  'Waiting people get the free seat, like after an approval');
set local role authenticated;

-- Attendance on an own-area event earns points.
select pg_temp.act_as('c1');
select pg_temp.draft('e5', jsonb_build_object('department_id', pg_temp.dept('Alpha'),
  'starts_at', now() - interval '30 minutes', 'ends_at', now() + interval '1 hour'));
select is(pg_temp.submit('e5'), 'published', 'An own-area event that has just started is published');
reset role;
insert into public.registrations (event_id, user_id) values (pg_temp.id('e5'), pg_temp.id('02'));
insert into public.attendance (registration_id, mode, scanned_by)
select id, 'scan', pg_temp.id('c1') from public.registrations where event_id = pg_temp.id('e5');
update public.events set status = 'completed' where id = pg_temp.id('e5');
select public.award_event_points(pg_temp.id('e5'));
select is((select points::int from public.point_awards where event_id = pg_temp.id('e5') and user_id = pg_temp.id('02')), 10,
  'Attendance on it earns points');
set local role authenticated;

-- ---------------------------------------------------------------------------
-- Still waits for approval
-- ---------------------------------------------------------------------------
select pg_temp.act_as('c1');
select pg_temp.draft('b1', jsonb_build_object('department_id', pg_temp.dept('Beta')));
select is(pg_temp.submit('b1'), 'pending', 'Another department waits');
select pg_temp.draft('b2', '{"institute_id": 1}');
select is(pg_temp.submit('b2'), 'pending', 'A department admin choosing the parent institute waits');
select pg_temp.draft('b3');
select is(pg_temp.submit('b3'), 'pending', 'An event with no department or institute waits');
select pg_temp.draft('b4', jsonb_build_object('club_id', pg_temp.club('T68 Club')));
select is(pg_temp.submit('b4'), 'pending', 'A club event waits, also when its creator is admin of that department');
select pg_temp.act_as('c3');
select pg_temp.draft('b5', '{"institute_id": 2}');
select is(pg_temp.submit('b5'), 'pending', 'Another institute waits');
select pg_temp.draft('b6', jsonb_build_object('department_id', pg_temp.dept('Gamma')));
select is(pg_temp.submit('b6'), 'pending', 'A department of another institute waits');
select pg_temp.act_as('f1');
select pg_temp.draft('b7', jsonb_build_object('department_id', pg_temp.dept('Alpha')));
select is(pg_temp.submit('b7'), 'pending', 'Faculty wait');
select pg_temp.act_as('a1');
select pg_temp.draft('b8', jsonb_build_object('department_id', pg_temp.dept('Alpha')));
select is(pg_temp.submit('b8'), 'pending', 'A university-wide admin waits');
select pg_temp.act_as('50');
select pg_temp.draft('b9', jsonb_build_object('department_id', pg_temp.dept('Alpha')));
select is(pg_temp.submit('b9'), 'pending', 'The super admin waits');

select pg_temp.act_as('c4');
select pg_temp.draft('d1', jsonb_build_object('department_id', pg_temp.dept('Alpha')));
select pg_temp.act_as('50');
select public.revoke_admin(pg_temp.scope_id('c4'));
select pg_temp.act_as('c4');
select is(pg_temp.submit('d1'), 'pending', 'Someone who is no longer admin waits');

select pg_temp.act_as('f1');
select pg_temp.draft('d2', jsonb_build_object('department_id', pg_temp.dept('Alpha')));
select public.set_event_role(pg_temp.id('d2'), 't68pc1@paruluniversity.ac.in', 'event_admin');
select pg_temp.act_as('c1');
select is(pg_temp.submit('d2'), 'pending', 'An area admin who is only the named organiser does not publish it');

select pg_temp.draft('d3', jsonb_build_object('department_id', pg_temp.dept('Alpha')));
select public.set_event_role(pg_temp.id('d3'), '25UG680004', 'event_admin');
select pg_temp.act_as('04');
select is(pg_temp.submit('d3'), 'pending', 'The named organiser cannot publish the admin''s draft');
select is(pg_temp.state('d3'), 'pending|false|true|false', 'A waiting event is not verified and earns nothing');

reset role;
select is((select count(*)::int from public.change_log where action = 'event_published_own_area'), 5,
  'Only the five own-area events are logged that way');
set local role authenticated;

-- Other live events keep today's answer.
select pg_temp.act_as('c3');
select public.decide_request('event', pg_temp.id('b7'), true);
select pg_temp.act_as('f1');
select throws_ok($$ select pg_temp.submit('b7') $$, '22023', 'event_not_editable', 'An approved event cannot be submitted again');

-- ---------------------------------------------------------------------------
-- The admin's own edits stay live
-- ---------------------------------------------------------------------------
select pg_temp.act_as('c3');
select lives_ok($$ select public.update_event(pg_temp.id('e2'), pg_temp.moved('Admin edit')) $$, 'The admin changes title, venue and time');
select is(pg_temp.state('e2'), 'published|true|true|true', 'It stays live');
select lives_ok($$ select public.set_event_days(pg_temp.id('e2'), pg_temp.two_days(8)) $$, 'The admin changes the days');
select lives_ok($$ select public.set_event_questions(pg_temp.id('e2'), '[{"kind":"short_text","label":"Shirt size"}]') $$,
  'The admin adds a question');
select is(pg_temp.state('e2'), 'published|true|true|true', 'It is still live');

-- ---------------------------------------------------------------------------
-- Naming the organiser
-- ---------------------------------------------------------------------------
select pg_temp.act_as('c1');
select lives_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680001', 'event_admin') $$, 'The creator names a student');
select lives_ok($$ select public.set_event_role(pg_temp.id('e1'), 't68pf2@paruluniversity.ac.in', 'event_admin') $$, 'And a faculty member');
select throws_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680005', 'event_admin') $$,
  '22023', 'person_not_verified', 'An unverified student cannot be the organiser');
select lives_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680005', 'volunteer') $$, 'They can still volunteer');
select throws_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680005', 'event_admin') $$,
  '22023', 'person_not_verified', 'A volunteer is not made organiser while unverified');
select is(pg_temp.role_on('e1', '05'), 'volunteer', 'Their role did not change');
select public.set_event_role(pg_temp.id('e1'), '25UG680004', 'event_admin');
select pg_temp.act_as('c3');
select throws_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680002', 'event_admin') $$,
  '42501', 'not_event_organizer', 'An area admin who did not create the event names nobody');

-- ---------------------------------------------------------------------------
-- What a student organiser can do on that event
-- ---------------------------------------------------------------------------
select pg_temp.act_as('01');
select lives_ok($$ select public.update_event(pg_temp.id('e1'), pg_temp.moved('Student edit')) $$, 'The organiser changes title, venue and time');
select is(pg_temp.state('e1'), 'published|true|true|true', 'The event stays live');
select lives_ok($$ select public.set_event_days(pg_temp.id('e1'), pg_temp.two_days(5)) $$, 'The organiser changes the days');
select lives_ok($$ select public.set_certificate_rule(pg_temp.id('e1'), 2::smallint) $$, 'The organiser sets the certificate rule');
select lives_ok($$ select public.set_event_questions(pg_temp.id('e1'), '[{"kind":"short_text","label":"Shirt size"}]') $$,
  'The organiser adds a question');
select is(pg_temp.state('e1'), 'published|true|true|true', 'The event is still live');
select lives_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680003', 'coordinator') $$, 'The organiser adds a coordinator');
select lives_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680002', 'volunteer') $$, 'And a volunteer');
select lives_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680002', 'coordinator') $$, 'And changes that role');
select lives_ok($$ select public.remove_event_helper(pg_temp.id('e1'), pg_temp.id('02')) $$, 'And removes them');
select lives_ok($$ select public.add_event_helper(pg_temp.id('e1'), '25UG680002') $$, 'The older add function works too');

-- Not another organiser
select throws_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680006', 'event_admin') $$,
  '42501', 'not_event_owner', 'An organiser cannot name another organiser');
select throws_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680003', 'event_admin') $$,
  '42501', 'not_event_owner', 'Nor promote a coordinator');
select throws_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680004', 'volunteer') $$,
  '42501', 'not_event_owner', 'Nor change another organiser');
select throws_ok($$ select public.remove_event_helper(pg_temp.id('e1'), pg_temp.id('04')) $$,
  '42501', 'not_event_owner', 'Nor remove another organiser');
select is(public.add_event_helper(pg_temp.id('e1'), '25UG680004') ->> 'already', 'true', 'The older add function leaves an organiser alone');
select is(pg_temp.role_on('e1', '04'), 'event_admin', 'The other organiser is still organiser');

-- Not another event
select throws_ok($$ select public.update_event(pg_temp.id('e2'), pg_temp.moved('No')) $$, '42501', 'not_event_organizer', 'No edit on another event');
select throws_ok($$ select public.set_event_days(pg_temp.id('e2'), pg_temp.two_days(5)) $$, '42501', 'not_event_organizer', 'No days');
select throws_ok($$ select public.set_event_questions(pg_temp.id('e2'), '[]') $$, '42501', 'not_event_organizer', 'No questions');
select throws_ok($$ select public.set_certificate_rule(pg_temp.id('e2'), 1::smallint) $$, '42501', 'not_event_organizer', 'No certificate rule');
select throws_ok($$ select public.cancel_event(pg_temp.id('e2')) $$, '42501', 'not_event_organizer', 'No cancelling');
select throws_ok($$ select public.set_event_role(pg_temp.id('e2'), '25UG680002', 'volunteer') $$, '42501', 'not_event_organizer', 'No adding people');
select throws_ok($$ select public.remove_event_helper(pg_temp.id('e2'), pg_temp.id('02')) $$, '42501', 'not_event_organizer', 'No removing people');

-- Leaving
select lives_ok($$ select public.remove_event_helper(pg_temp.id('e1'), pg_temp.id('01')) $$, 'An organiser can leave');
select throws_ok($$ select public.update_event(pg_temp.id('e1'), pg_temp.moved('No')) $$, '42501', 'not_event_organizer', 'And then has no rights');

-- Faculty organiser, the creator, a university-wide admin
select pg_temp.act_as('f2');
-- The window has to keep fitting the two days set above.
select lives_ok($$ select public.update_event(pg_temp.id('e1'), pg_temp.moved('Faculty edit')
    || jsonb_build_object('starts_at', now() + interval '5 days', 'ends_at', now() + interval '6 days 1 hour')) $$,
  'A faculty organiser edits');
select is(pg_temp.state('e1'), 'published|true|true|true', 'And the event stays live');
select pg_temp.act_as('c1');
select lives_ok($$ select public.set_event_role(pg_temp.id('e1'), 't68pf2@paruluniversity.ac.in', 'coordinator') $$, 'The creator can change an organiser');
select pg_temp.act_as('a1');
select lives_ok($$ select public.set_event_role(pg_temp.id('e1'), '25UG680006', 'event_admin') $$, 'A university-wide admin can name one');
select lives_ok($$ select public.remove_event_helper(pg_temp.id('e1'), pg_temp.id('06')) $$, 'And remove one');
select pg_temp.act_as('04');
select lives_ok($$ select public.cancel_event(pg_temp.id('e1')) $$, 'A student organiser cancels the event');

-- Club event: the whole team owns it, a named organiser does not.
select pg_temp.act_as('06');
select lives_ok($$ select public.set_event_role(pg_temp.id('b4'), '25UG680002', 'event_admin') $$, 'A team member names an organiser');
select pg_temp.act_as('02');
select throws_ok($$ select public.set_event_role(pg_temp.id('b4'), '25UG680003', 'event_admin') $$,
  '42501', 'not_event_owner', 'The named organiser of a club event cannot');

-- Its creator leaves the team: creating a club event does not make it theirs.
select pg_temp.act_as('c1');
select lives_ok($$ select public.set_event_role(pg_temp.id('b4'), '25UG680004', 'event_admin') $$, 'The creator can while on the team');
reset role;
update public.club_members set is_team = false where club_id = pg_temp.club('T68 Club') and user_id = pg_temp.id('c1');
set local role authenticated;
select throws_ok($$ select public.set_event_role(pg_temp.id('b4'), '25UG680003', 'event_admin') $$,
  '42501', 'not_event_organizer', 'After leaving the team the creator names nobody');
select pg_temp.act_as('06');
select public.set_event_role(pg_temp.id('b4'), 't68pc1@paruluniversity.ac.in', 'event_admin');
select pg_temp.act_as('c1');
select throws_ok($$ select public.set_event_role(pg_temp.id('b4'), '25UG680003', 'event_admin') $$,
  '42501', 'not_event_owner', 'Not even when the team names them organiser');
select throws_ok($$ select public.remove_event_helper(pg_temp.id('b4'), pg_temp.id('04')) $$,
  '42501', 'not_event_owner', 'Nor can they remove another organiser');
select is(pg_temp.role_on('b4', '03'), null, 'Nobody was added');

-- ---------------------------------------------------------------------------
-- The creator stops being admin of the area
-- ---------------------------------------------------------------------------
select pg_temp.act_as('c2');
select pg_temp.draft(k, jsonb_build_object('department_id', pg_temp.dept('Beta'))) from unnest(array['ca','cb','cc','cd']) k;
select pg_temp.draft('cf', jsonb_build_object('department_id', pg_temp.dept('Beta'),
  'starts_at', now() - interval '30 minutes', 'ends_at', now() + interval '1 hour'));
select pg_temp.submit(k) from unnest(array['ca','cb','cc','cd','cf']) k;
select public.set_event_role(pg_temp.id(k), '25UG680001', 'event_admin') from unnest(array['cb','cc','cd']) k;
select is((public.update_event(pg_temp.id('ca'), pg_temp.moved('While admin'))).status::text, 'published', 'While admin, the creator''s edit stays live');
select pg_temp.act_as('01');
select public.set_event_days(pg_temp.id('cb'), pg_temp.two_days(5));
select is(pg_temp.state('cb'), 'published|true|true|true', 'And so does the organiser''s');

-- Still an admin afterwards, but of another department.
select pg_temp.act_as('50');
select public.grant_admin(pg_temp.id('c2'), null, pg_temp.dept('Gamma'));
select public.revoke_admin(pg_temp.scope_id('c2'));
-- Live before this rule existed: no log row, and marked as reviewed by the backfill.
reset role;
insert into public.events (id, title, venue, starts_at, ends_at, department_id, creator_id, creator_role, status, is_verified, approved_by_review)
values (pg_temp.id('ce'), 'T68 ce', 'Lab 1', now() + interval '1 day', now() + interval '1 day 2 hours', pg_temp.dept('Beta'),
  pg_temp.id('c2'), 'ad', 'published', true, true);
set local role authenticated;

select pg_temp.act_as('c2');
select is((public.update_event(pg_temp.id('ca'), pg_temp.moved('No longer admin'))).status::text, 'pending',
  'After that, the creator''s edit goes for approval');
select is(pg_temp.state('ca'), 'pending|false|true|false', 'And the event is no longer verified');
select public.set_event_days(pg_temp.id('cb'), pg_temp.two_days(8));
select is(pg_temp.state('cb'), 'pending|false|true|false', 'So does a change of days');
select is((public.update_event(pg_temp.id('cc'), pg_temp.ev('T68 cc', '{"description": "New text"}'))).status::text, 'published',
  'A new description alone does not, like for other events');
select pg_temp.act_as('01');
select is((public.update_event(pg_temp.id('cc'), pg_temp.moved('Organiser edit'))).status::text, 'pending', 'The organiser''s edit goes for approval too');
select public.set_event_days(pg_temp.id('cd'), pg_temp.two_days(5));
select is(pg_temp.state('cd'), 'pending|false|true|false', 'And their change of days');

-- Once started it follows the rule for approved events: only the approver adds days.
select pg_temp.act_as('c2');
select throws_ok($$ select public.set_event_days(pg_temp.id('cf'), jsonb_build_array(
    jsonb_build_object('starts_at', now() - interval '30 minutes', 'ends_at', now() + interval '1 hour'),
    jsonb_build_object('starts_at', now() + interval '2 days', 'ends_at', now() + interval '2 days 1 hour'))) $$,
  '22023', 'event_started', 'The creator cannot add days once it has started');
select pg_temp.act_as('c3');
select lives_ok($$ select public.set_event_days(pg_temp.id('cf'), jsonb_build_array(
    jsonb_build_object('starts_at', now() - interval '30 minutes', 'ends_at', now() + interval '1 hour'),
    jsonb_build_object('starts_at', now() + interval '2 days', 'ends_at', now() + interval '2 days 1 hour'))) $$,
  'The approver can');
select is(pg_temp.state('cf'), 'published|true|true|true', 'And it stays live');

select pg_temp.act_as('c2');
select is((public.update_event(pg_temp.id('ce'), pg_temp.moved('Old event'))).status::text, 'published', 'An older live event keeps its behaviour');
select public.set_event_days(pg_temp.id('ce'), pg_temp.two_days(5));
select is(pg_temp.state('ce'), 'published|true|true|true', 'Also for its days');

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
reset role;
select is(has_function_privilege('authenticated', to_regprocedure('public.is_event_owner(uuid)'), 'execute'), false,
  'The ownership helper is not callable from the app');
select is(has_function_privilege('authenticated', to_regprocedure('public.own_area_ended(uuid)'), 'execute'), false,
  'Nor is the helper for a lost area');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select public.submit_event('00000000-0000-0000-0000-0000000000e2') $$, '42501', null, 'Anon cannot submit');
select throws_ok($$ select public.set_event_role('00000000-0000-0000-0000-0000000000e2', '25UG680002', 'event_admin') $$,
  '42501', null, 'Anon cannot name an organiser');
select throws_ok($$ select public.remove_event_helper('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-000000000002') $$,
  '42501', null, 'Anon cannot remove anyone');
reset role;

select * from finish();
rollback;
