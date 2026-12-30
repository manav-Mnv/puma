-- T49: custom questions, guests, full first sign-up, registration list.
begin;
create extension if not exists pgtap with schema extensions;
select plan(111);

-- f0 host (faculty). 01 student 25UG, 02 student 2503..., 03 old short sign-up, 04 no sign-up,
-- ad global admin, da scope admin of department A, db scope admin of department B,
-- co coordinator, g1 guest, g2 second guest (never signs up).
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000049' || k)::uuid,
       't49p' || k || case when k like 'e%' then '@gmail.com' else '@paruluniversity.ac.in' end,
       now(), jsonb_build_object('name', 'Person ' || k)
from unnest(array['f0','01','02','03','04','ad','da','db','c0','e1','e2']) k;

insert into public.departments (institute_id, name) values (1, 'T49 Dept A'), (2, 'T49 Dept B');

create function pg_temp.pid(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000049' || k)::uuid $$;
create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.pid(k), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.dept(n text) returns smallint language sql security definer as $$
  select id from public.departments where name = 'T49 Dept ' || n;
$$;
create function pg_temp.event(n text) returns uuid language sql security definer as $$ select id from public.events where title = n $$;
-- Question ids are chosen by the client.
create function pg_temp.q(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000049' || n)::uuid $$;
create function pg_temp.a(n int, v jsonb) returns jsonb language sql as $$ select jsonb_build_object(pg_temp.q(n)::text, v) $$;
create function pg_temp.question(n int, kind text, required boolean default false) returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('id', pg_temp.q(n), 'kind', kind, 'label', 'Question ' || n,
    'required', required,
    'options', case when kind like '%choice' then '["Red","Blue"]'::jsonb end));
$$;
create function pg_temp.signup(sid text, dept smallint) returns jsonb language sql as $$
  select jsonb_build_object('full_name', 'Asha Patel', 'student_id', sid, 'institute_id', 1,
    'department_id', dept, 'gender', 'prefer_not_to_say', 'programme', 'B.Tech CSE', 'programme_years', 4,
    'semester', 3, 'phone', '+91 98765 43210', 'residence', 'hosteller', 'consent', true);
$$;
create function pg_temp.profile(k text) returns public.profiles language sql security definer as $$
  select * from public.profiles where id = pg_temp.pid(k);
$$;
create function pg_temp.regs(n text, k text) returns int language sql security definer as $$
  select count(*)::int from public.registrations where event_id = pg_temp.event(n) and user_id = pg_temp.pid(k);
$$;
create function pg_temp.notes(k text, p_kind text) returns int language sql security definer as $$
  select count(*)::int from public.notifications where user_id = pg_temp.pid(k) and kind = p_kind;
$$;
create function pg_temp.answer(k text, n int) returns jsonb language sql security definer as $$
  select a.value from public.event_answers a join public.registrations r on r.id = a.registration_id
  where r.user_id = pg_temp.pid(k) and a.question_id = pg_temp.q(n);
$$;
create function pg_temp.log_rows(p_action text) returns int language sql security definer as $$
  select count(*)::int from public.change_log where action = p_action;
$$;

update public.profiles set role = 'faculty', institute_id = 1, consent_at = now(), onboarded_at = now(),
  is_staff = true, staff_mis_id = 'EMP949', designation = 'Prof', phone = '9876543210', personal_email = 't49h@gmail.com'
where id = pg_temp.pid('f0');
update public.profiles set role = 'admin' where id = pg_temp.pid('ad');
insert into public.admin_scopes (user_id, department_id) values
  (pg_temp.pid('da'), pg_temp.dept('A')), (pg_temp.pid('db'), pg_temp.dept('B'));

insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, status, is_verified)
select t, 'Hall', now() + s, now() + e, pg_temp.pid('f0'), 'faculty', 'published', true
from (values
  ('T49 Ask', interval '1 day', interval '1 day 2 hours'),
  ('T49 Other', interval '1 day', interval '1 day 2 hours'),
  ('T49 Plain', interval '1 day', interval '1 day 2 hours'),
  ('T49 Camp', interval '-1 hour', interval '2 days'),
  ('T49 Today', interval '-1 hour', interval '2 hours')) x(t, s, e);
update public.events set institute_id = 1 where title = 'T49 Ask';
update public.event_days set ends_at = now() + interval '1 hour' where event_id = pg_temp.event('T49 Camp');
insert into public.event_days (event_id, day_no, starts_at, ends_at)
values (pg_temp.event('T49 Camp'), 2, now() + interval '1 day', now() + interval '2 days');
insert into public.event_helpers (event_id, user_id, added_by, role)
values (pg_temp.event('T49 Ask'), pg_temp.pid('c0'), pg_temp.pid('f0'), 'coordinator');

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Full sign-up
-- ---------------------------------------------------------------------------
select pg_temp.act_as('01');
select ok('student_id' = any (public.signup_missing_fields()), 'A new student has missing fields');
select throws_ok($$ select public.complete_signup(pg_temp.signup('25UG490001', pg_temp.dept('B'))) $$,
  '22023', 'invalid_department', 'Another institute''s department is refused');
select throws_ok($$ select public.complete_signup(pg_temp.signup('25UG490001', null)) $$,
  '22023', 'invalid_department', 'Department is required when the institute has departments');
select throws_ok($$ select public.complete_signup(pg_temp.signup('25UG490001', pg_temp.dept('A')) - 'gender') $$,
  '22023', 'incomplete_profile', 'Gender is required');
select throws_ok($$ select public.complete_signup(pg_temp.signup('25UG490001', pg_temp.dept('A')) || '{"gender":"x"}') $$,
  '22023', 'incomplete_profile', 'Unknown gender is refused');
select throws_ok($$ select public.complete_signup(pg_temp.signup('25UG490001', pg_temp.dept('A')) || '{"programme_years":7}') $$,
  '22023', 'incomplete_profile', 'Programme length is 1 to 6');
select throws_ok($$ select public.complete_signup(pg_temp.signup('BAD', pg_temp.dept('A'))) $$,
  '22023', 'invalid_student_id', 'Bad student ID');
select throws_ok($$ select public.complete_signup(pg_temp.signup('25UG490001', pg_temp.dept('A')) || '{"phone":"123"}') $$,
  '22023', 'invalid_phone', 'Bad phone');
select throws_ok($$ select public.complete_signup(pg_temp.signup('25UG490001', pg_temp.dept('A')) || '{"consent":false}') $$,
  '22023', 'consent_required', 'Consent is required');
select lives_ok($$ select public.complete_signup(pg_temp.signup('25UG490001', pg_temp.dept('A'))) $$,
  'Sign-up with prefer_not_to_say works');
select lives_ok($$ select public.complete_signup(pg_temp.signup('25UG490001', pg_temp.dept('A'))) $$, 'Callable again');
select is(public.signup_missing_fields(), '{}'::text[], 'Nothing is missing');
select is((pg_temp.profile('01')).year::int, 2, 'Semester 3 is year 2');
select is((pg_temp.profile('01')).batch::int, 2025, 'Batch from 25UG');

select pg_temp.act_as('02');
select throws_ok($$ select public.complete_signup(pg_temp.signup('25UG490001', pg_temp.dept('A'))) $$,
  '23505', 'student_id_taken', 'A taken ID is refused');
select public.complete_signup(pg_temp.signup('2503490002', pg_temp.dept('A')));
select is((pg_temp.profile('02')).batch::int, 2025, 'Batch from 2503...');

-- Old app: short sign-up, then registration details, then register.
select pg_temp.act_as('03');
select public.complete_onboarding('{"full_name":"Old App","student_id":"24UG490003","institute_id":1,"consent":true}');
select throws_ok($$ select public.register_for_event(pg_temp.event('T49 Plain')) $$,
  '42501', 'registration_details_missing', 'Old app still gets the details step');
select public.save_registration_details('{"course":"BCA","year":2,"semester":3,"phone":"9876543213","residence":"day_scholar"}');
select lives_ok($$ select public.register_for_event(pg_temp.event('T49 Plain')) $$, 'Old sign-up then register works');
select ok('gender' = any (public.signup_missing_fields()), 'The new app still asks an old account for gender');

-- ---------------------------------------------------------------------------
-- Guests
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.complete_guest_signup('{"full_name":"A","college":"XY","phone":"9876543214","consent":true}') $$,
  '22023', 'guest_has_parul_email', 'A Parul account cannot be a guest');
select pg_temp.act_as('e1');
select throws_ok($$ select public.complete_guest_signup('{"full_name":"Guest One","phone":"9876543214","consent":true}') $$,
  '22023', 'incomplete_profile', 'Guest needs a college');
select throws_ok($$ select public.complete_guest_signup('{"full_name":"Guest One","college":"MSU","phone":"9876543214"}') $$,
  '22023', 'consent_required', 'Guest consent is required');
select lives_ok($$ select public.complete_guest_signup('{"full_name":"Guest One","college":"MSU","phone":"9876543214","consent":true}') $$,
  'Guest sign-up works');
select is(public.signup_missing_fields(), '{}'::text[], 'Guest is complete');
select throws_ok($$ select public.register_for_event(pg_temp.event('T49 Plain')) $$,
  '42501', 'guests_not_allowed', 'Guests are refused by default');
select throws_ok($$ select public.set_event_options(pg_temp.event('T49 Plain'), true) $$,
  '42501', 'not_event_organizer', 'A guest cannot change options');
select pg_temp.act_as('f0');
select public.set_event_options(pg_temp.event('T49 Plain'), true);
select pg_temp.act_as('e1');
select lives_ok($$ select public.register_for_event(pg_temp.event('T49 Plain')) $$, 'Allowed guest registers');
select pg_temp.act_as('01');
select throws_ok($$ select public.complete_guest_signup('{}') $$,
  '22023', 'guest_has_parul_email', 'A student cannot become a guest');

-- ---------------------------------------------------------------------------
-- Questions: organiser side
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.set_event_questions(pg_temp.event('T49 Ask'), '[]') $$,
  '42501', 'not_event_organizer', 'A student cannot set questions');
select pg_temp.act_as('f0');
select public.set_event_questions(pg_temp.event('T49 Other'),
  jsonb_build_array(pg_temp.question(9, 'short_text')));
select throws_ok($$ select public.set_event_questions(pg_temp.event('T49 Ask'),
  jsonb_build_array(pg_temp.question(9, 'short_text'))) $$,
  '22023', 'invalid_questions', 'Another event''s question id is refused');
select throws_ok($$ select public.set_event_questions(pg_temp.event('T49 Ask'),
  jsonb_build_array(pg_temp.question(1, 'single_choice') || '{"options":["One"]}')) $$,
  '22023', 'invalid_questions', 'A choice needs two options');
select throws_ok($$ select public.set_event_questions(pg_temp.event('T49 Ask'),
  (select jsonb_agg('{"kind":"short_text","label":"Many"}'::jsonb) from generate_series(1, 31))) $$,
  '22023', 'invalid_questions', 'At most 30 questions');
select is((select count(*)::int from public.set_event_questions(pg_temp.event('T49 Ask'), jsonb_build_array(
    pg_temp.question(1, 'short_text', true), pg_temp.question(2, 'long_text'),
    pg_temp.question(3, 'single_choice'), pg_temp.question(4, 'multiple_choice'),
    pg_temp.question(5, 'checkbox'), pg_temp.question(6, 'link')))), 6, 'Six kinds saved');

-- ---------------------------------------------------------------------------
-- Registering with answers
-- ---------------------------------------------------------------------------
select pg_temp.act_as('01');
select throws_ok($$ select public.register_for_event(pg_temp.event('T49 Ask')) $$,
  '22023', 'answers_required', 'Old function refuses required questions');
select throws_ok($$ select public.register_with_answers(pg_temp.event('T49 Ask'), pg_temp.a(2, '"hi"')) $$,
  '22023', 'answers_required', 'Missing required answer is refused');
select is(pg_temp.regs('T49 Ask', '01'), 0, 'No registration saved');
select is(pg_temp.notes('01', 'registered'), 1 - 1, 'No notification saved');

select throws_ok(format($$ select public.register_with_answers(pg_temp.event('T49 Ask'),
    pg_temp.a(1, '"ok"') || pg_temp.a(%s, %L)) $$, n, v), '22023', 'invalid_answer', d)
from (values
  (1, '5', 'short_text must be text'),
  (1, to_jsonb(repeat('x', 301))::text, 'short_text is at most 300'),
  (2, to_jsonb(repeat('x', 3001))::text, 'long_text is at most 3000'),
  (3, '"Green"', 'single_choice must be listed'),
  (4, '["Red","Red"]', 'multiple_choice must be distinct'),
  (4, '["Green"]', 'multiple_choice must be listed'),
  (4, '"Red"', 'multiple_choice must be a list'),
  (5, '"yes"', 'checkbox must be a boolean'),
  (6, '"ftp://x.com"', 'link must be http'),
  (6, to_jsonb('https://x.com/' || repeat('a', 500))::text, 'link is at most 500'),
  (9, '"x"', 'Another event''s question is refused')) x(n, v, d);

select lives_ok($$ select public.register_with_answers(pg_temp.event('T49 Ask'),
    pg_temp.a(1, '"Asha"') || pg_temp.a(2, '"Long"') || pg_temp.a(3, '"Red"') ||
    pg_temp.a(4, '["Red","Blue"]') || pg_temp.a(5, 'true') || pg_temp.a(6, '"https://example.com/a"')) $$,
  'Six good answers register');
select lives_ok($$ select public.register_with_answers(pg_temp.event('T49 Ask')) $$, 'Registering twice is fine');
select lives_ok($$ select public.register_for_event(pg_temp.event('T49 Ask')) $$, 'So is the old function');
select is(pg_temp.regs('T49 Ask', '01'), 1, 'One registration');
select is(pg_temp.answer('01', 1), '"Asha"'::jsonb, 'Answer kept');
select is(pg_temp.notes('01', 'registered'), 1, 'One registration notification');

select pg_temp.act_as('02');
select public.register_with_answers(pg_temp.event('T49 Ask'), pg_temp.a(1, '"Bina"'));

-- Late question: notify, pending, answer.
select pg_temp.act_as('f0');
select public.set_event_questions(pg_temp.event('T49 Ask'), jsonb_build_array(
    pg_temp.question(1, 'short_text', true), pg_temp.question(2, 'long_text'),
    pg_temp.question(3, 'single_choice'), pg_temp.question(4, 'multiple_choice'),
    pg_temp.question(5, 'checkbox'), pg_temp.question(6, 'link'),
    pg_temp.question(7, 'short_text', true), pg_temp.question(8, 'checkbox', true)));
select is(pg_temp.notes('02', 'event_questions'), 1, 'One notification per call, not per question');
-- Changing the kind of an answered question is covered in 023.

select pg_temp.act_as('01');
select is((select count(*)::int from public.my_pending_questions(pg_temp.event('T49 Ask'))), 2, 'Two questions pending');
select is(public.answer_event_questions(pg_temp.event('T49 Ask'), pg_temp.a(7, '"Yes"') || pg_temp.a(8, 'false')), 1,
  'An unticked required checkbox is still missing');
select is(public.answer_event_questions(pg_temp.event('T49 Ask'), pg_temp.a(8, 'true')), 0, 'Nothing missing');
select is((select count(*)::int from public.my_pending_questions()), 0, 'Nothing pending');
select lives_ok($$ select public.answer_event_questions(pg_temp.event('T49 Ask'), pg_temp.a(8, 'true')) $$,
  'Saving again is fine');
select pg_temp.act_as('04');
select throws_ok($$ select public.answer_event_questions(pg_temp.event('T49 Ask'), '{}') $$,
  'P0002', 'not_registered', 'Only registered people answer');

-- Removing: answered ones are archived, unanswered ones deleted.
select pg_temp.act_as('f0');
select public.set_event_questions(pg_temp.event('T49 Ask'), '[]');
reset role;
select is((select count(*)::int from public.event_questions
           where event_id = pg_temp.event('T49 Ask') and archived_at is not null), 8, 'Answered questions are archived');
select public.set_event_questions(pg_temp.event('T49 Other'), '[]')
from (select pg_temp.act_as('f0')) x;
select is((select count(*)::int from public.event_questions where id = pg_temp.q(9)), 0,
  'Unanswered question is deleted');

-- ---------------------------------------------------------------------------
-- Late registration on a multi-day event
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act_as('01');
select throws_ok($$ select public.register_for_event(pg_temp.event('T49 Camp')) $$,
  '22023', 'registration_closed', 'Closed once day 1 started');
select lives_ok($$ select public.register_for_event(pg_temp.event('T49 Today')) $$, 'One-day event stays open');
select pg_temp.act_as('f0');
select public.set_event_options(pg_temp.event('T49 Camp'), p_late_registration => true);
select pg_temp.act_as('01');
select lives_ok($$ select public.register_for_event(pg_temp.event('T49 Camp')) $$, 'Open when allowed');
select is((select guests_allowed::text || late_registration::text from public.event_feed
           where id = pg_temp.event('T49 Camp')), 'falsetrue', 'Feed shows the flags');

-- ---------------------------------------------------------------------------
-- List and download
-- ---------------------------------------------------------------------------
select throws_ok($$ select * from public.event_registrations(pg_temp.event('T49 Ask')) $$,
  '42501', 'not_event_organizer', 'A student cannot list');
select pg_temp.act_as('c0');
select throws_ok($$ select * from public.event_registrations(pg_temp.event('T49 Ask')) $$,
  '42501', 'not_event_organizer', 'A coordinator cannot list');
select throws_ok($$ select * from public.export_event_registrations(pg_temp.event('T49 Ask')) $$,
  '42501', 'not_event_organizer', 'A coordinator cannot download');
select pg_temp.act_as('f0');
select is((select total::int from public.event_registrations(pg_temp.event('T49 Ask'), null, 1)), 2, 'Organiser lists, with total');
select is((select answers ->> pg_temp.q(1)::text from public.event_registrations(pg_temp.event('T49 Ask'), '25UG49')),
  'Asha', 'Search and answers');
select is(pg_temp.log_rows('list_downloaded'), 0, 'Listing is not logged');
select is((select count(*)::int from public.export_event_registrations(pg_temp.event('T49 Ask'))), 2, 'Download');
select is(pg_temp.log_rows('list_downloaded'), 1, 'Download writes one log row');

-- ---------------------------------------------------------------------------
-- Batch correction
-- ---------------------------------------------------------------------------
select pg_temp.act_as('db');
select throws_ok($$ select public.admin_set_batch(pg_temp.pid('01'), 2024::smallint, 'Lateral entry') $$,
  '42501', 'not_scope_admin', 'Another department''s admin is refused');
select pg_temp.act_as('da');
select throws_ok($$ select public.admin_set_batch(pg_temp.pid('01'), 2024::smallint, ' ') $$,
  '22023', 'reason_required', 'Reason is required');
select lives_ok($$ select public.admin_set_batch(pg_temp.pid('01'), 2024::smallint, 'Lateral entry') $$,
  'Scope admin corrects the batch');
select is((pg_temp.profile('01')).batch::int, 2024, 'Batch changed');
select is(pg_temp.log_rows('batch_changed'), 1, 'Correction logged');
select pg_temp.act_as('01');
select public.complete_signup(pg_temp.signup('25UG490001', pg_temp.dept('A')));
select is((pg_temp.profile('01')).batch::int, 2024, 'Signing up again keeps the correction');

-- ---------------------------------------------------------------------------
-- RLS and grants
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.event_answers
           where registration_id in (select id from public.registrations where user_id = pg_temp.pid('02'))), 0,
  'Another student''s answers are hidden');
select ok((select count(*) from public.event_answers) > 0, 'Own answers are visible');
select is((select count(*)::int from public.event_questions where event_id = pg_temp.event('T49 Ask')), 0,
  'Archived questions are hidden');
select throws_ok($$ insert into public.event_questions (event_id, position, kind, label)
  values (pg_temp.event('T49 Ask'), 1, 'short_text', 'Hack') $$, '42501', null, 'No direct question insert');
select throws_ok($$ update public.event_answers set value = '"x"' $$, '42501', null, 'No direct answer update');
select throws_ok($$ update public.profiles set batch = 2000 $$, '42501', null, 'No direct batch update');
select throws_ok($$ select public.register_core(pg_temp.event('T49 Ask'), '{}') $$, '42501', null, 'register_core is internal');
select throws_ok($$ select * from public.registration_rows(pg_temp.event('T49 Ask'), null) $$, '42501', null,
  'registration_rows is internal');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.event_answers $$, '42501', null, 'anon cannot read answers');
select throws_ok(format('select public.%s', f), '42501', null, 'anon cannot execute ' || f)
from unnest(array[
  'complete_signup(''{}'')', 'complete_guest_signup(''{}'')', 'signup_missing_fields()',
  'admin_set_batch(null, null, null)', 'set_event_questions(null, ''[]'')', 'set_event_options(null)',
  'register_with_answers(null)', 'answer_event_questions(null, ''{}'')', 'my_pending_questions()',
  'event_registrations(null)', 'export_event_registrations(null)']) f;
reset role;

-- ---------------------------------------------------------------------------
-- Points: home department and batch, never guests
-- ---------------------------------------------------------------------------
insert into public.attendance (registration_id, mode)
select id, 'scan' from public.registrations where event_id = pg_temp.event('T49 Plain');
insert into public.attendance_days (attendance_id, event_day_id, mode)
select a.id, d.id, 'scan' from public.attendance a
join public.registrations r on r.id = a.registration_id
join public.event_days d on d.event_id = r.event_id
where r.event_id = pg_temp.event('T49 Plain')
on conflict do nothing;
update public.events set status = 'completed', approved_by_review = true where id = pg_temp.event('T49 Plain');
select public.award_event_points(pg_temp.event('T49 Plain'));
select is((select count(*)::int from public.point_awards where event_id = pg_temp.event('T49 Plain')), 1,
  'Guests get no points');
select is((select batch::int from public.point_awards where user_id = pg_temp.pid('03')), 2024, 'Award stores the batch');
update public.profiles set home_department_id = pg_temp.dept('A') where id = pg_temp.pid('03');
select is((select department_id from public.point_awards where user_id = pg_temp.pid('03')), pg_temp.dept('A'),
  'A later department fills the empty award');

-- Review findings.
reset role;
update public.profiles set gender = 'female', institute_id = 1, home_department_id = pg_temp.dept('A')
where id = pg_temp.pid('01');
select pg_temp.act_as('ad');
select is((public.set_role(pg_temp.pid('01'), 'student')).gender::text, null, 'set_role does not return gender');
update public.profiles set institute_id = 2 where id = pg_temp.pid('01');
select is((pg_temp.profile('01')).home_department_id, null, 'A new institute drops the old department');

update public.registrations set status = 'cancelled' where event_id = pg_temp.event('T49 Ask');
select pg_temp.act_as('f0');
select is((select count(*)::int from public.event_registrations(pg_temp.event('T49 Ask'))), 0,
  'People who cancelled are not listed');
select throws_ok($$ select public.set_event_questions(pg_temp.event('T49 Other'), jsonb_build_array(
    jsonb_build_object('id', pg_temp.q(9), 'kind', 'single_choice', 'label', 'Pick one', 'options', '[1,2]'::jsonb))) $$,
  '22023', 'invalid_questions', 'Choices must be text');

update public.profiles set is_guest = true, full_name = 'Guest', guest_college = 'Other College', phone = '9876543210',
  consent_at = now(), onboarded_at = now()
where id = pg_temp.pid('e2');
select pg_temp.act_as('ad');
select lives_ok($$ select public.admin_update_student_id(pg_temp.pid('e2'), '25UG490099', 'Joined Parul') $$,
  'A guest can be given a student ID');

reset role;
select pg_temp.act_as('f0');
select throws_ok($$ select public.set_event_options(pg_temp.event('T49 Plain'), true, true) $$,
  '22023', 'event_not_editable', 'A finished event keeps its options');
select throws_ok($$ select public.complete_signup(pg_temp.signup('25UG490077', pg_temp.dept('A'))) $$,
  '22023', 'already_staff', 'Staff cannot turn into a student');

select * from finish();
rollback;
