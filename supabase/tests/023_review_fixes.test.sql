-- Review fixes for T47 to T49 (20270107000001).
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

-- f0 host (faculty), da scope admin of department A, db of department B, s1 s2 students, sc scanner.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000050' || k)::uuid, 'rf' || k || '@paruluniversity.ac.in', now(),
       jsonb_build_object('name', 'Person ' || k)
from unnest(array['f0','da','db','51','52','5c','a1','a2','a3']) k;
insert into public.departments (institute_id, name) values (1, 'RF Dept A'), (2, 'RF Dept B');

create function pg_temp.pid(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000050' || k)::uuid $$;
create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.pid(k), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.dept(n text) returns smallint language sql security definer as $$
  select id from public.departments where name = 'RF Dept ' || n;
$$;
create function pg_temp.event(n text) returns uuid language sql security definer as $$ select id from public.events where title = n $$;
create function pg_temp.q(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000050' || n)::uuid $$;
create function pg_temp.a(n int, v jsonb) returns jsonb language sql as $$ select jsonb_build_object(pg_temp.q(n)::text, v) $$;
create function pg_temp.question(n int, kind text, label text, required boolean default false) returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('id', pg_temp.q(n), 'kind', kind, 'label', label, 'required', required,
    'options', case when kind like '%choice' then '["Red","Blue"]'::jsonb end));
$$;
create function pg_temp.answer(n int) returns jsonb language sql security definer as $$
  select value from public.event_answers where question_id = pg_temp.q(n);
$$;
create function pg_temp.points(n text) returns int language sql security definer as $$
  select count(*)::int from public.point_awards where event_id = pg_temp.event(n);
$$;
create function pg_temp.count_of(p text) returns int language plpgsql security definer as $$
declare n int;
begin execute 'select count(*) from ' || p into n; return n; end;
$$;

update public.profiles set role = 'faculty', institute_id = 1, consent_at = now(), onboarded_at = now(),
  is_staff = true, staff_mis_id = 'EMP950', designation = 'Prof', phone = '9876543210', personal_email = 'rf@gmail.com'
where id = pg_temp.pid('f0');
update public.profiles set full_name = 'Student', student_id = '25UG5000' || right(id::text, 2), institute_id = 1,
  course = 'BTech', year = 2, semester = 3, phone = '9876543210', residence = 'hosteller',
  consent_at = now(), onboarded_at = now()
where id in (pg_temp.pid('51'), pg_temp.pid('52'));
-- The trigger on the role adds the scope.
update public.profiles set role = 'ad', department_id = pg_temp.dept('A') where id = pg_temp.pid('da');
update public.profiles set role = 'ad', department_id = pg_temp.dept('B') where id = pg_temp.pid('db');

insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, status, department_id)
values ('RF Pending', 'Hall', now() + interval '1 day', now() + interval '26 hours', pg_temp.pid('f0'), 'faculty', 'pending', pg_temp.dept('A'));
insert into public.event_questions (id, event_id, position, kind, label, required)
values (pg_temp.q(1), pg_temp.event('RF Pending'), 1, 'short_text', 'Name', true);

-- 1. Approver reads, then hears about changes. ------------------------------
set local role authenticated;
select pg_temp.act_as('da');
select is((select count(*)::int from public.event_questions), 1, 'Approver reads questions of a waiting event');
select is((select count(*)::int from public.event_days), 1, 'Approver reads its days');
select is(jsonb_array_length(public.review_event(pg_temp.event('RF Pending')) -> 'questions'), 1, 'review_event has questions');
select is(jsonb_array_length(public.review_event(pg_temp.event('RF Pending')) -> 'days'), 1, 'review_event has days');
select pg_temp.act_as('db');
select is((select count(*)::int from public.event_questions), 0, 'Another department does not read questions');
select is((select count(*)::int from public.event_days), 0, 'Nor days');
select pg_temp.act_as('da');
select public.decide_request('event', pg_temp.event('RF Pending'), true);

select pg_temp.act_as('51');
select public.register_with_answers(pg_temp.event('RF Pending'), pg_temp.a(1, '"Asha"'));
-- 6. Null cannot clear a required answer.
select throws_ok($$ select public.answer_event_questions(pg_temp.event('RF Pending'), pg_temp.a(1, 'null')) $$,
  '22023', 'answers_required', 'Null does not clear a required answer');
select throws_ok($$ select public.register_with_answers(pg_temp.event('RF Pending'), pg_temp.a(1, '""')) $$,
  '22023', 'answers_required', 'Nor does registering again with blank');
select is(pg_temp.answer(1), '"Asha"'::jsonb, 'Answer is still there');

-- 7. A changed question keeps old answers apart and is asked again.
select pg_temp.act_as('f0');
select public.set_event_questions(pg_temp.event('RF Pending'),
  jsonb_build_array(pg_temp.question(1, 'short_text', 'Name', true)));
select is(pg_temp.count_of($q$public.change_log where action = 'questions_changed'$q$), 0, 'Same list is not a change');
select public.set_event_questions(pg_temp.event('RF Pending'),
  jsonb_build_array(pg_temp.question(1, 'long_text', 'Full name', true)));
select is(pg_temp.count_of('public.event_questions where archived_at is not null'), 1, 'Old version archived');
select is(pg_temp.answer(1), null, 'New version has no answer');
select is(pg_temp.count_of($q$public.event_answers where value = '"Asha"'::jsonb$q$), 1, 'Old answer kept');
select is(pg_temp.count_of($q$public.change_log where action = 'questions_changed'$q$), 1, 'Change after approval is logged');
select is(pg_temp.count_of($q$public.notifications where kind = 'questions_changed' and user_id = pg_temp.pid('da')$q$), 1,
  'Approver is told');
select is((select status::text from public.events where id = pg_temp.event('RF Pending')), 'published', 'Event stays published');
select pg_temp.act_as('51');
select is((select count(*)::int from public.my_pending_questions(pg_temp.event('RF Pending'))), 1, 'Asked again');

-- 2. Points only for reviewed events. ---------------------------------------
reset role;
select pg_temp.act_as('f0');
insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, status)
values ('RF Direct', 'Hall', now() - interval '3 hours', now() + interval '1 hour', pg_temp.pid('f0'), 'faculty', 'published');
insert into public.registrations (event_id, user_id)
values (pg_temp.event('RF Direct'), pg_temp.pid('51'));
insert into public.attendance (registration_id, mode, scanned_by)
select id, 'scan', pg_temp.pid('5c') from public.registrations where event_id in (pg_temp.event('RF Direct'), pg_temp.event('RF Pending'));
update public.events set status = 'completed' where title in ('RF Direct', 'RF Pending');
select public.award_event_points(id) from public.events where title like 'RF %';
select is(pg_temp.points('RF Direct'), 0, 'A directly published event earns nothing');
select is(pg_temp.points('RF Pending'), 1, 'A reviewed event earns points');

-- 5. Department backfill stays inside the award's institute.
update public.profiles set institute_id = 2, home_department_id = pg_temp.dept('B') where id = pg_temp.pid('51');
select is((select department_id from public.point_awards where user_id = pg_temp.pid('51')), null,
  'Another institute''s department is not copied');
update public.profiles set institute_id = 1, home_department_id = pg_temp.dept('A') where id = pg_temp.pid('51');
select is((select department_id from public.point_awards where user_id = pg_temp.pid('51')), pg_temp.dept('A'),
  'The award institute''s department is');

-- 7. No question changes on finished or cancelled events.
set local role authenticated;
select pg_temp.act_as('f0');
select throws_ok($$ select public.set_event_questions(pg_temp.event('RF Pending'), '[]') $$,
  '22023', 'event_not_editable', 'Completed event is closed to question changes');
reset role;
update public.events set status = 'cancelled' where title = 'RF Direct';
set local role authenticated;
select throws_ok($$ select public.set_event_questions(pg_temp.event('RF Direct'), '[]') $$,
  '22023', 'event_not_editable', 'So is a cancelled one');

-- 3. Seat limit on a started multi-day event. -------------------------------
reset role;
insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, status)
values ('RF Camp', 'Hall', date_trunc('second', now()) - interval '2 days', date_trunc('second', now()) + interval '2 days',
        pg_temp.pid('f0'), 'faculty', 'published');
set local role authenticated;
select lives_ok($$ select public.update_event(e.id, jsonb_build_object('title', e.title, 'venue', e.venue,
    'starts_at', e.starts_at, 'ends_at', e.ends_at, 'seat_limit', 40))
  from (select id, title, venue, starts_at, ends_at from public.events where title = 'RF Camp') e $$,
  'Seat limit changes on a started event');
select throws_ok($$ select public.update_event(pg_temp.event('RF Camp'), jsonb_build_object('title', 'RF Camp',
    'venue', 'Hall', 'starts_at', now() - interval '1 day', 'ends_at', now() + interval '2 days')) $$,
  '22023', 'event_in_past', 'Moving the start into the past is still refused');

-- 4. A day scanner keeps the account.
reset role;
insert into public.attendance_days (attendance_id, event_day_id, mode, scanned_by)
select a.id, d.id, 'scan', pg_temp.pid('52') from public.attendance a
join public.registrations r on r.id = a.registration_id
join public.event_days d on d.event_id = r.event_id and d.day_no = 1
where r.event_id = pg_temp.event('RF Direct')
on conflict (attendance_id, event_day_id) do update set scanned_by = excluded.scanned_by;
set local role authenticated;
select pg_temp.act_as('52');
select throws_ok($$ select public.delete_my_account() $$,
  '22023', 'cannot_delete_account_with_records', 'Day scanner cannot delete the account');

-- Only review sets the stamp.
select throws_ok($$ update public.events set approved_by_review = true $$, '42501', null, 'Clients cannot stamp events');

-- 8. The backfill itself: faculty before admin, from the log or from the staff flag.
reset role;
update public.profiles set role = 'faculty' where id = pg_temp.pid('a1');
update public.profiles set role = 'ad', department_id = pg_temp.dept('A') where id in (pg_temp.pid('a1'), pg_temp.pid('a3'));
update public.profiles set role = 'ad', department_id = pg_temp.dept('A'), is_staff = true where id = pg_temp.pid('a2');
update public.profiles set role_before_admin = null where id in (pg_temp.pid('a1'), pg_temp.pid('a2'), pg_temp.pid('a3'));
-- a2 predates the change log.
delete from public.change_log where action = 'role_changed' and person_id = pg_temp.pid('a2');
update public.profiles p set role_before_admin = 'faculty'
where p.role = 'ad' and p.role_before_admin is null
  and coalesce(
    (select l.details ->> 'from' = 'faculty' from public.change_log l
     where l.action = 'role_changed' and l.person_id = p.id
       and l.details ->> 'to' = 'ad' and l.details ->> 'from' <> 'ad'
     order by l.id desc limit 1),
    p.is_staff);
select is((select role_before_admin::text from public.profiles where id = pg_temp.pid('a1')), 'faculty', 'Faculty by the log');
select is((select role_before_admin::text from public.profiles where id = pg_temp.pid('a2')), 'faculty', 'Staff restores to faculty');
select is((select role_before_admin::text from public.profiles where id = pg_temp.pid('a3')), null, 'A student stays a student');

select * from finish();
rollback;
