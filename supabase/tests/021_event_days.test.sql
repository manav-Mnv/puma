-- T48: event days, per-day check-in, certificate rule, points.
-- now() is fixed inside a test, so "the next day" is made by moving the event_days rows back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(72);

-- f0 host (faculty). 01 comes all three days, 02 self check-in and scan, 03 one day, 04 one day,
-- 05 never comes, 06 coordinator, 07 volunteer, 08 volunteer never scanned, 09 added by hand.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000048' || k)::uuid, 't48p' || k || '@paruluniversity.ac.in', now(),
       jsonb_build_object('name', 'Person ' || k)
from unnest(array['f0','01','02','03','04','05','06','07','08','09']) k;

update public.profiles set role = 'faculty', institute_id = 1, consent_at = now(), onboarded_at = now(),
  is_staff = true, staff_mis_id = 'EMP948', designation = 'Prof', phone = '9876543210', personal_email = 't48h@gmail.com'
where id = '00000000-0000-0000-0000-0000000048f0';

update public.profiles
set student_id = '25UG4800' || right(id::text, 2), institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9876543211', residence = 'hosteller', consent_at = now(), onboarded_at = now()
where parul_email like 't48p0%';

create function pg_temp.pid(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000048' || k)::uuid $$;
create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.pid(k), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.event(n text) returns uuid language sql security definer as $$ select id from public.events where title = n $$;
-- One hour long days, p_offsets whole days from now.
create function pg_temp.days(p_offsets int[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object(
    'starts_at', now() + make_interval(days => o) - interval '30 minutes',
    'ends_at', now() + make_interval(days => o) + interval '30 minutes') order by n)
  from unnest(p_offsets) with ordinality as x(o, n);
$$;
create function pg_temp.window_of(t text, s interval, e interval) returns jsonb language sql as $$
  select jsonb_build_object('title', t, 'venue', 'Lab 1', 'starts_at', now() + s, 'ends_at', now() + e);
$$;
create function pg_temp.day_count(n text) returns int language sql security definer as $$
  select count(*)::int from public.event_days where event_id = pg_temp.event(n);
$$;
create function pg_temp.day_start(n text, d int) returns timestamptz language sql security definer as $$
  select starts_at from public.event_days where event_id = pg_temp.event(n) and day_no = d;
$$;
create function pg_temp.shift(n text, by_ interval) returns void language sql security definer as $$
  update public.event_days set starts_at = starts_at + by_, ends_at = ends_at + by_ where event_id = pg_temp.event(n);
$$;
create function pg_temp.scan(k text) returns jsonb language sql as $$
  select public.check_in_by_ticket(pg_temp.event('T48 Camp'), 't48tkt' || k);
$$;
create function pg_temp.attendance_rows(k text) returns int language sql security definer as $$
  select count(*)::int from public.attendance a join public.registrations r on r.id = a.registration_id
  where r.user_id = pg_temp.pid(k);
$$;
create function pg_temp.day_rows(k text) returns int language sql security definer as $$
  select count(*)::int from public.attendance_days ad join public.attendance a on a.id = ad.attendance_id
  join public.registrations r on r.id = a.registration_id where r.user_id = pg_temp.pid(k);
$$;
create function pg_temp.cert(k text) returns text language sql security definer as $$
  select (c.snapshot ->> 'days_attended') || '/' || (c.snapshot ->> 'days_total')
  from public.certificates c join public.attendance a on a.id = c.attendance_id
  join public.registrations r on r.id = a.registration_id where r.user_id = pg_temp.pid(k);
$$;
create function pg_temp.serial(k text) returns text language sql security definer as $$
  select c.serial from public.certificates c join public.attendance a on a.id = c.attendance_id
  join public.registrations r on r.id = a.registration_id where r.user_id = pg_temp.pid(k);
$$;
create function pg_temp.awards() returns table (who text, points int, reason text, days int)
language sql security definer as $$
  select right(user_id::text, 2), points, reason, days from public.point_awards
  where event_id = pg_temp.event('T48 Camp') order by 1;
$$;

insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, status, is_verified, checkin_code)
values ('T48 Camp', 'Hall 1', now() - interval '30 minutes', now() + interval '30 minutes',
        pg_temp.pid('f0'), 'faculty', 'published', true, 'secret48');
-- Only reviewed events earn points (023).
update public.events set approved_by_review = true where title = 'T48 Camp';
insert into public.registrations (event_id, user_id, ticket_code)
select pg_temp.event('T48 Camp'), pg_temp.pid(k), 't48tkt' || k
from unnest(array['01','02','03','04','05','06','07','08','09']) k;
insert into public.event_helpers (event_id, user_id, added_by, role) values
  (pg_temp.event('T48 Camp'), pg_temp.pid('06'), pg_temp.pid('f0'), 'coordinator'),
  (pg_temp.event('T48 Camp'), pg_temp.pid('07'), pg_temp.pid('f0'), 'volunteer'),
  (pg_temp.event('T48 Camp'), pg_temp.pid('08'), pg_temp.pid('f0'), 'volunteer');

create temp table code_box (code text);
insert into code_box select public.checkin_code_for_slot('secret48', floor(extract(epoch from now()) / 20)::bigint);
grant select on code_box to authenticated;

-- ---------------------------------------------------------------------------
-- Days follow the event window
-- ---------------------------------------------------------------------------
select is(pg_temp.day_count('T48 Camp'), 1, 'A direct insert gives one day');

set local role authenticated;
select pg_temp.act_as('f0');
select lives_ok($$ select public.create_event_draft(pg_temp.window_of('T48 Moved', '10 days', '10 days 1 hour')) $$, 'create_event_draft works');
select is(pg_temp.day_count('T48 Moved'), 1, 'create_event_draft gives one day');
-- Made live directly, as create_event used to leave it. Approval itself is tested in 020.
reset role;
update public.events set status = 'published', is_verified = true where title = 'T48 Moved';
set local role authenticated;
select public.update_event(pg_temp.event('T48 Moved'), pg_temp.window_of('T48 Moved', '11 days', '11 days 1 hour'));
select is(pg_temp.day_start('T48 Moved', 1), now() + interval '11 days', 'update_event moves the single day');
select public.set_event_days(pg_temp.event('T48 Moved'), pg_temp.days(array[11, 12]));
select is(pg_temp.day_count('T48 Moved'), 2, 'set_event_days makes two days');
select public.update_event(pg_temp.event('T48 Moved'),
  pg_temp.window_of('T48 Moved', interval '13 days' - interval '30 minutes', interval '14 days 30 minutes'));
select is(pg_temp.day_start('T48 Moved', 2), now() + interval '14 days' - interval '30 minutes', 'Moving both ends shifts every day');
select throws_ok(
  $$ select public.update_event(pg_temp.event('T48 Moved'),
       pg_temp.window_of('T48 Moved', interval '13 days' - interval '30 minutes', interval '13 days 2 hours')) $$,
  '22023', 'invalid_event', 'A window that cuts off a day is invalid');

select throws_ok($$ select public.set_event_days(pg_temp.event('T48 Moved'), pg_temp.days(array[20, 20])) $$,
  '22023', 'invalid_days', 'Days cannot overlap');
select throws_ok(
  $$ select public.set_event_days(pg_temp.event('T48 Moved'), (
       select jsonb_agg(jsonb_build_object('starts_at', b + h, 'ends_at', b + h + interval '1 hour') order by h)
       from (select (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '20 days 9 hours')
                    at time zone 'Asia/Kolkata' as b) x,
            unnest(array[interval '0', interval '3 hours']) h)) $$,
  '22023', 'invalid_days', 'One day per date');
select throws_ok($$ select public.set_event_days(pg_temp.event('T48 Moved'), '{}'::jsonb) $$,
  '22023', 'invalid_days', 'Days must be a list');
select throws_ok($$ select public.set_event_days(pg_temp.event('T48 Moved'), '[{"starts_at":"abc","ends_at":"def"}]'::jsonb) $$,
  '22023', 'invalid_days', 'Times must be times');
select lives_ok($$ select public.set_certificate_rule(pg_temp.event('T48 Moved'), 2::smallint) $$, 'Rule of two days');
select public.set_event_days(pg_temp.event('T48 Moved'), pg_temp.days(array[13]));
select is((select cert_min_days::int from public.events where id = pg_temp.event('T48 Moved')), 1,
  'Removing a day lowers the rule');

select public.set_event_days(pg_temp.event('T48 Camp'), pg_temp.days(array[0, 1, 2]));
select is(pg_temp.day_count('T48 Camp'), 3, 'The camp has three days');
select lives_ok($$ select public.set_certificate_rule(pg_temp.event('T48 Camp'), 2::smallint) $$, 'Rule 2 of 3');
select throws_ok($$ select public.set_certificate_rule(pg_temp.event('T48 Camp'), 4::smallint) $$,
  '22023', 'min_days_too_high', 'The rule cannot ask for more days than there are');

-- ---------------------------------------------------------------------------
-- Coordinators and volunteers cannot change days, rule or decisions
-- ---------------------------------------------------------------------------
select pg_temp.act_as('06');
select throws_ok($$ select public.set_event_days(pg_temp.event('T48 Camp'), pg_temp.days(array[0])) $$,
  '42501', 'not_event_organizer', 'A coordinator cannot set days');
select throws_ok($$ select public.set_certificate_rule(pg_temp.event('T48 Camp'), 1::smallint) $$,
  '42501', 'not_event_organizer', 'A coordinator cannot set the rule');
select throws_ok($$ select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('06'), 'give', 'Me please') $$,
  '42501', 'not_event_organizer', 'A coordinator cannot decide');
select throws_ok($$ select * from public.certificate_list(pg_temp.event('T48 Camp')) $$,
  '42501', 'not_event_organizer', 'A coordinator cannot read the certificate list');
select pg_temp.act_as('07');
select throws_ok($$ select public.set_event_days(pg_temp.event('T48 Camp'), pg_temp.days(array[0])) $$,
  '42501', 'not_event_organizer', 'A volunteer cannot set days');
select throws_ok($$ select public.set_certificate_rule(pg_temp.event('T48 Camp'), 1::smallint) $$,
  '42501', 'not_event_organizer', 'A volunteer cannot set the rule');
select throws_ok($$ select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('07'), 'give', 'Me please') $$,
  '42501', 'not_event_organizer', 'A volunteer cannot decide');

-- ---------------------------------------------------------------------------
-- Day 1
-- ---------------------------------------------------------------------------
select pg_temp.act_as('f0');
select is(pg_temp.scan('01') - array['full_name', 'student_id', 'verification_status', 'avatar_url'],
  '{"status":"ok","day_no":1,"days_total":3}'::jsonb, 'Day 1 scan');
select is(pg_temp.scan('01') ->> 'status', 'already', 'Second scan the same day');
select pg_temp.act_as('02');
select is(public.self_check_in(pg_temp.event('T48 Camp'), (select code from code_box)) ->> 'status', 'ok', 'Self check-in');
select is(public.self_check_in(pg_temp.event('T48 Camp'), (select code from code_box)) ->> 'status', 'already', 'Self check-in twice');
select pg_temp.act_as('f0');
select is(pg_temp.scan('02') ->> 'status', 'already', 'A scan after self check-in adds nothing');
select pg_temp.scan(k) from unnest(array['03', '04', '06', '07']) k;
reset role;
insert into public.attendance (registration_id, mode)
select id, 'manual' from public.registrations where ticket_code = 't48tkt09';
set local role authenticated;
select results_eq(
  $$ select day_no::int, checked_in from public.event_day_counts(pg_temp.event('T48 Camp')) $$,
  $$ values (1, 7), (2, 0), (3, 0) $$, 'Counts per day');
select throws_ok($$ select public.complete_event(pg_temp.event('T48 Camp')) $$,
  '22023', 'event_not_started', 'A three day event cannot be completed on day 1');

-- Between two days
select pg_temp.shift('T48 Camp', interval '-12 hours');
select throws_ok($$ select pg_temp.scan('01') $$, '22023', 'checkin_closed', 'No scan between days');
select pg_temp.act_as('02');
select throws_ok($$ select public.self_check_in(pg_temp.event('T48 Camp'), (select code from code_box)) $$,
  '22023', 'checkin_closed', 'No self check-in between days');

-- ---------------------------------------------------------------------------
-- Day 2
-- ---------------------------------------------------------------------------
select pg_temp.shift('T48 Camp', interval '-12 hours');
select pg_temp.act_as('f0');
select is(pg_temp.scan('01') - array['full_name', 'student_id', 'verification_status', 'avatar_url'],
  '{"status":"ok","day_no":2,"days_total":3}'::jsonb, 'Same pass works on day 2');
select is(pg_temp.scan('01') ->> 'status', 'already', 'But once a day');
select pg_temp.act_as('02');
select is(public.self_check_in(pg_temp.event('T48 Camp'), (select code from code_box)) ->> 'status', 'ok', 'Self check-in day 2');
select pg_temp.act_as('f0');
select is(pg_temp.scan('02') ->> 'status', 'already', 'Then the scan says already');
select is(pg_temp.attendance_rows('01'), 1, 'Still one attendance row');
select is(pg_temp.day_rows('01'), 2, 'Two day rows');
select is(pg_temp.day_rows('02'), 2, 'Self and scan make one row per day');
select throws_ok($$ select public.set_event_days(pg_temp.event('T48 Camp'), pg_temp.days(array[0])) $$,
  '22023', 'day_has_checkins', 'A day with check-ins cannot be removed');

-- Decisions
select throws_ok($$ select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('05'), 'give', 'Helped a lot') $$,
  '22023', 'not_attended', 'No certificate for someone who never came');
select throws_ok($$ select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('02'), 'withhold') $$,
  '22023', 'reason_required', 'A decision needs a reason');
select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('02'), 'withhold', 'Left early');
select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('04'), 'give', 'Was ill');
select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('03'), 'give', 'Mistake');
select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('03'), 'clear');
select results_eq(
  $$ select right(student_id, 2), days_attended, qualifies, decision from public.certificate_list(pg_temp.event('T48 Camp')) order by 1 $$,
  $$ values ('01', 2, true, null::text), ('02', 2, true, 'withhold'), ('03', 1, false, null), ('04', 1, false, 'give'),
            ('06', 1, false, null), ('07', 1, false, null), ('09', 1, false, null) $$,
  'The list shows days, rule and decisions');
reset role;
select results_eq(
  $$ select action, count(*)::int, count(details ->> 'reason')::int from public.change_log
     where action like 'certificate\_%' group by action order by action $$,
  $$ values ('certificate_decision_cleared', 1, 1), ('certificate_give', 2, 2), ('certificate_withhold', 1, 1) $$,
  'Every decision is logged with its reason');
set local role authenticated;

select pg_temp.act_as('03');
select is((select count(*)::int from public.attendance_days), 1, 'A student sees only their own days');
select throws_ok($$ select * from public.certificate_decisions $$, '42501', null, 'Decisions are not readable');
select throws_ok($$ insert into public.attendance_days (attendance_id, event_day_id, mode) values (gen_random_uuid(), 1, 'self') $$,
  '42501', null, 'No direct day insert');
select throws_ok($$ insert into public.point_awards (user_id, event_id, reason, points, days) values (pg_temp.pid('03'), pg_temp.event('T48 Camp'), 'attended', 999, 1) $$,
  '42501', null, 'No direct points');
select pg_temp.act_as('05');
select throws_ok($$ select * from public.event_day_counts(pg_temp.event('T48 Camp')) $$,
  '42501', 'not_event_organizer', 'A student cannot read the counts');

-- ---------------------------------------------------------------------------
-- Day 3 and completion
-- ---------------------------------------------------------------------------
select pg_temp.shift('T48 Camp', interval '-1 day');
select pg_temp.act_as('f0');
select pg_temp.scan('01');
select is(public.complete_event(pg_temp.event('T48 Camp')) ->> 'issued', '2', 'Rule plus give, minus withhold');
select results_eq(
  $$ select * from pg_temp.awards() $$,
  $$ values ('01', 16, 'attended', 3), ('02', 13, 'attended', 2), ('03', 10, 'attended', 1),
            ('04', 10, 'attended', 1), ('06', 20, 'coordinator', 1), ('07', 15, 'volunteer', 1) $$,
  'Points; nothing for unscanned or added by hand');
select is(public.complete_event(pg_temp.event('T48 Camp')) ->> 'issued', '0', 'Completing twice issues nothing');
select results_eq(
  $$ select count(*)::int, sum(points)::int from pg_temp.awards() $$,
  $$ values (6, 84) $$, 'Awards are unchanged');
select is(pg_temp.cert('01'), '3/3', 'The certificate records the days');
select throws_ok($$ select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('01'), 'withhold', 'Too late') $$,
  '22023', 'certificate_already_issued', 'No withholding after issue');
select is(public.verify_certificate(pg_temp.serial('01')) ->> 'valid', 'true', 'The serial still verifies');
select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('03'), 'give', 'Spoke on day 1');
select is(pg_temp.cert('03'), '1/3', 'Give after completion issues at once');
select public.set_certificate_decision(pg_temp.event('T48 Camp'), pg_temp.pid('02'), 'clear');
select isnt(pg_temp.cert('02'), null, 'Lifting a withhold after the event issues the certificate');
select throws_ok($$ select public.set_certificate_rule(pg_temp.event('T48 Camp'), 1::smallint) $$,
  '22023', 'event_not_editable', 'The rule is fixed after completion');
select pg_temp.act_as('01');
select is((select count(*)::int from public.point_awards), 1, 'A student sees only their own points');
select is((select batch::int from public.point_awards), 2025, 'Batch comes from the student ID');

-- ---------------------------------------------------------------------------
-- Overlapping day windows, anonymous visitors, deletion
-- ---------------------------------------------------------------------------
reset role;
insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, status, is_verified) values
  ('T48 Night', 'Hall 2', now() - interval '10 hours', now() + interval '1 hour', pg_temp.pid('f0'), 'faculty', 'published', true),
  ('T48 Draft', 'Hall 3', now() + interval '1 day', now() + interval '2 days', pg_temp.pid('f0'), 'faculty', 'draft', false);
insert into public.event_days (event_id, day_no, starts_at, ends_at)
values (pg_temp.event('T48 Night'), 2, now() + interval '90 minutes', now() + interval '5 hours');
select is(
  public.event_day_at(pg_temp.event('T48 Night'), now()),
  (select id from public.event_days where event_id = pg_temp.event('T48 Night') and day_no = 1),
  'The day in progress wins');
update public.event_days set ends_at = now() - interval '1 hour' where event_id = pg_temp.event('T48 Night') and day_no = 1;
select is(
  public.event_day_at(pg_temp.event('T48 Night'), now()),
  (select id from public.event_days where event_id = pg_temp.event('T48 Night') and day_no = 2),
  'Otherwise the later start wins');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.event_days where event_id = pg_temp.event('T48 Night')), 2,
  'A visitor sees the days of a published event');
select is((select count(*)::int from public.event_days where event_id = pg_temp.event('T48 Draft')), 0,
  'But not of a draft');
select throws_ok($$ select * from public.attendance_days $$, '42501', null, 'A visitor cannot read attendance days');
reset role;

select is(
  (select count(*)::int from unnest(array[
     'public.set_event_days(uuid,jsonb)', 'public.event_day_counts(uuid)', 'public.set_certificate_rule(uuid,smallint)',
     'public.certificate_list(uuid)', 'public.set_certificate_decision(uuid,uuid,text,text)',
     'public.event_day_at(uuid,timestamptz)', 'public.award_event_points(uuid)',
     'public.issue_certificates(uuid,uuid)', 'public.batch_from_student_id(text)']) f
   where has_function_privilege('anon', f, 'execute')),
  0, 'Visitors can run none of the new functions');
select is(
  (select count(*)::int from unnest(array[
     'public.event_day_at(uuid,timestamptz)', 'public.award_event_points(uuid)',
     'public.issue_certificates(uuid,uuid)', 'public.batch_from_student_id(text)']) f
   where has_function_privilege('authenticated', f, 'execute')),
  0, 'Signed-in users cannot run the internal ones');

select lives_ok($$ delete from public.events where id = pg_temp.event('T48 Camp') $$, 'A whole event can be deleted');
select is(
  (select count(*)::int from public.attendance_days) + (select count(*)::int from public.point_awards), 0,
  'Its days and points go with it');

insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, organizer_name, status, decided_at)
values ('T48 Running', 'Lab', now() - interval '5 minutes', now() + interval '1 hour', pg_temp.pid('01'), 'student', 'x', 'published', now());
select pg_temp.act_as('01');
select throws_ok($$ select public.set_event_days(pg_temp.event('T48 Running'), jsonb_build_array(
    jsonb_build_object('starts_at', now() - interval '5 minutes', 'ends_at', now() + interval '1 hour'),
    jsonb_build_object('starts_at', now() + interval '2 days', 'ends_at', now() + interval '2 days 1 hour'))) $$,
  '22023', 'event_started', 'Days cannot be added to an approved event that has started');

-- Second review.
reset role;
select pg_temp.act_as('f0');
insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, status)
values ('T48 Past', 'Hall', now() + interval '1 day', now() + interval '1 day 1 hour', pg_temp.pid('f0'), 'faculty', 'published');
select throws_ok($$ select public.set_event_days(pg_temp.event('T48 Past'), jsonb_build_array(jsonb_build_object(
    'starts_at', now() - interval '3 days', 'ends_at', now() - interval '3 days' + interval '1 hour'))) $$,
  '22023', 'event_in_past', 'Days cannot be moved into the past');

select * from finish();
rollback;
