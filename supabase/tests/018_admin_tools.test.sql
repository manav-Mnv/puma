-- T32 (#49): Admin student-ID tools and self-serve delete_my_account.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- s1, s2, s3 students; a1 admin; 50 super admin; f1 faculty host
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid,
       't32_' || k || '@paruluniversity.ac.in',
       now(),
       jsonb_build_object('name', 'T32 Person ' || k)
from unnest(array['01','02','03','a1','50','f1']) k;

update public.profiles
set student_id = case right(id::text, 2)
      when '01' then '25UG000001'
      when '02' then '25UG000002'
      else '25UG000003'
    end,
    institute_id = 1,
    course = 'B.Tech',
    year = 1,
    semester = 1,
    phone = '987654321' || right(id::text, 1),
    residence = 'hosteller',
    consent_at = now(),
    onboarded_at = now()
where right(id::text, 2) in ('01', '02', '03');

update public.profiles set role = 'admin', consent_at = now(), onboarded_at = now(), institute_id = 1,
  is_staff = true, staff_mis_id = 'EMP901', designation = 'Dean', phone = '9876543210', personal_email = 'a1@gmail.com'
where right(id::text, 2) = 'a1';

update public.profiles set role = 'super_admin' where right(id::text, 2) = '50';
update public.profiles set role = 'faculty', consent_at = now(), onboarded_at = now(), institute_id = 1,
  is_staff = true, staff_mis_id = 'EMP902', designation = 'Prof', phone = '9876543211', personal_email = 'f1@gmail.com'
where right(id::text, 2) = 'f1';

truncate public.change_log;

create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || k, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.pid(k text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || k)::uuid;
$$;

-- Host creates a 1-seat published event; s1 registers and s2 joins waiting list;
-- s1 also got a certificate in a completed past event so we verify cert cascade.
insert into public.events (id, title, venue, starts_at, ends_at, creator_id, creator_role, status, is_verified, seat_limit)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Limited Workshop', 'Lab 1', now() + interval '2 days', now() + interval '2 days 2 hours', pg_temp.pid('f1'), 'faculty', 'published', true, 1),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Past Event', 'Hall A', now() - interval '2 days', now() - interval '1 day', pg_temp.pid('f1'), 'faculty', 'published', true, null);

set local role authenticated;
select pg_temp.act_as('01');
select lives_ok($$ select public.register_for_event('aaaaaaaa-0000-0000-0000-000000000001') $$, 's1 takes the only seat');
select pg_temp.act_as('02');
select lives_ok($$ select public.register_for_event('aaaaaaaa-0000-0000-0000-000000000001') $$, 's2 joins waiting list');
reset role;

insert into public.registrations (id, event_id, user_id, ticket_code, status)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002', pg_temp.pid('01'), 'PAST-01', 'registered');
insert into public.attendance (id, registration_id, mode, scanned_by)
values ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'scan', pg_temp.pid('f1'));
insert into public.certificates (attendance_id, serial, snapshot)
values ('cccccccc-0000-0000-0000-000000000001', 'EDGE-DELTEST01', jsonb_build_object('student_name', 'T32 Person 01', 'event_title', 'Past Event'));

-- 1. Student cannot free or edit student IDs -------------------------------
set local role authenticated;
select pg_temp.act_as('01');
select throws_ok(
  $$ select public.admin_update_student_id(pg_temp.pid('02'), null, 'Wrong number') $$,
  '42501', 'not_admin', 'A student cannot free someone else''s student ID'
);

-- 2. Admin student ID validation & freeing ----------------------------------
select pg_temp.act_as('a1');
select throws_ok(
  $$ select public.admin_update_student_id(pg_temp.pid('01'), null, '  ') $$,
  '22023', 'reason_required', 'Reason is mandatory to change or free a student ID'
);
select throws_ok(
  $$ select public.admin_update_student_id(pg_temp.pid('01'), '25UG000002', 'Swap attempt') $$,
  '23505', 'student_id_taken', 'Cannot assign a student ID already used by another account'
);
select throws_ok(
  $$ select public.admin_update_student_id(pg_temp.pid('50'), '25UG000099', 'Super check') $$,
  '42501', 'not_allowed_to_set_role', 'Admin cannot edit Super Admin'
);
select ok(
  (select student_id from public.admin_update_student_id(pg_temp.pid('01'), null, 'Typo during onboarding')) is null,
  'Admin frees a wrongly claimed student ID'
);
reset role;
select ok(
  (select onboarded_at from public.profiles where id = pg_temp.pid('01')) is null,
  'Clearing student_id resets onboarded_at so typo user must re-onboard'
);
select is(
  (select details->>'remarks' from public.change_log where action = 'student_id_changed' and person_id = pg_temp.pid('01') order by id desc limit 1),
  'Typo during onboarding',
  'Student ID change reason is stored in change_log'
);

-- Real owner s3 can now claim the freed ID 25UG000001
set local role authenticated;
select pg_temp.act_as('03');
select is(
  (select student_id from public.complete_onboarding(jsonb_build_object(
    'full_name', 'Real Owner',
    'student_id', '25UG000001',
    'institute_id', 1,
    'consent', true
  ))),
  '25UG000001',
  'Real owner can register with the freed student ID'
);

-- Admin corrects a student ID directly
select pg_temp.act_as('a1');
select is(
  (select student_id from public.admin_update_student_id(pg_temp.pid('02'), '25UG000022', 'Fixed trailing digit')),
  '25UG000022',
  'Admin corrects a student ID directly'
);

-- 3. Delete my account guards & cascade -------------------------------------
-- Super Admin cannot delete self
select pg_temp.act_as('50');
select throws_ok(
  $$ select public.delete_my_account() $$,
  '42501', 'cannot_delete_super_admin', 'Only Super Admin cannot self-delete'
);

-- Faculty host who created events / scanned cannot self-delete
select pg_temp.act_as('f1');
select throws_ok(
  $$ select public.delete_my_account() $$,
  '22023', 'cannot_delete_account_with_records', 'Host/scanner with historical records gets clear refusal'
);

-- Student s1 deletes ONLY their own account (never someone else's)
select pg_temp.act_as('01');
select lives_ok($$ select public.delete_my_account() $$, 'Student deletes own account');
reset role;

select is((select count(*)::int from auth.users where id = pg_temp.pid('01')), 0, 'Deleted student removed from auth.users');
select is((select count(*)::int from public.profiles where id = pg_temp.pid('01')), 0, 'Deleted student cascaded out of profiles');
select is((select count(*)::int from public.certificates where serial = 'EDGE-DELTEST01'), 0, 'Deleted student certificate removed from verification');
select is(public.verify_certificate('EDGE-DELTEST01') ->> 'valid', 'false', 'Deleted certificate QR returns invalid');
select is(
  (select status::text from public.registrations where event_id = 'aaaaaaaa-0000-0000-0000-000000000001' and user_id = pg_temp.pid('02')),
  'registered',
  'Waitlisted student s2 was promoted automatically when registered student deleted account'
);
select is(
  (select count(*)::int from public.change_log where action = 'student_id_changed' and person_id = pg_temp.pid('01')),
  1,
  'Change log retains historical record without FK after user deletion'
);
select is(
  (select count(*)::int from auth.users where id = pg_temp.pid('02')),
  1,
  'Other student s2 remains untouched'
);

select * from finish();
rollback;
