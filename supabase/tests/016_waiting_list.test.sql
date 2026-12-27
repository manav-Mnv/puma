-- T31 — Seat limit and FIFO waiting list (rebased on T25 + T28).
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'host@paruluniversity.ac.in', now(), '{"full_name":"Prof. Host"}'),
  ('00000000-0000-0000-0000-0000000000b1', 's1@paruluniversity.ac.in', now(), '{"full_name":"Student 1"}'),
  ('00000000-0000-0000-0000-0000000000b2', 's2@paruluniversity.ac.in', now(), '{"full_name":"Student 2"}'),
  ('00000000-0000-0000-0000-0000000000b3', 's3@paruluniversity.ac.in', now(), '{"full_name":"Student 3"}'),
  ('00000000-0000-0000-0000-0000000000b4', 's4@paruluniversity.ac.in', now(), '{"full_name":"Student 4"}'),
  ('00000000-0000-0000-0000-0000000000b5', 's5@paruluniversity.ac.in', now(), '{"full_name":"Student 5"}');

update public.profiles set role = 'faculty' where id = '00000000-0000-0000-0000-0000000000f1';
update public.profiles
set student_id = '25UG10000' || right(id::text, 1),
    institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '987654321' || right(id::text, 1),
    residence = 'hosteller', personal_email = right(id::text, 2) || '@gmail.com',
    consent_at = now(), onboarded_at = now()
where id in (
  '00000000-0000-0000-0000-0000000000b1',
  '00000000-0000-0000-0000-0000000000b2',
  '00000000-0000-0000-0000-0000000000b3',
  '00000000-0000-0000-0000-0000000000b4'
);
-- b5 has completed short onboarding without registration details (T25).
update public.profiles
set student_id = '25UG100005', institute_id = 1, consent_at = now(), onboarded_at = now()
where id = '00000000-0000-0000-0000-0000000000b5';

insert into public.events (id, title, venue, starts_at, ends_at, creator_id, creator_role, status, is_verified, seat_limit)
values
  ('00000000-0000-0000-0000-0000000000e1', 'Small Lab', 'Lab 1', now() + interval '2 hours',
   now() + interval '4 hours', '00000000-0000-0000-0000-0000000000f1', 'faculty', 'published', true, 1),
  ('00000000-0000-0000-0000-0000000000e2', 'Open Talk', 'Hall 1', now() + interval '2 hours',
   now() + interval '4 hours', '00000000-0000-0000-0000-0000000000f1', 'faculty', 'published', true, null);

set local role authenticated;

-- 1. Unlimited event still registers normally
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e2')).status,
  'registered'::public.registration_status,
  '1. Unlimited event registers student normally'
);

-- 2-3. Seat limit = 1: b1 gets the seat, pressing twice stays registered
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'registered'::public.registration_status,
  '2. First student gets the single seat'
);
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'registered'::public.registration_status,
  '3. Pressing register twice is idempotent'
);

-- 4-8. b2 and b3 join the waiting list in FIFO order
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'waiting'::public.registration_status,
  '4. Second student joins the waiting list'
);
select is(
  public.waiting_position('00000000-0000-0000-0000-0000000000e1'),
  1,
  '5. Second student is position 1 in line'
);
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'waiting'::public.registration_status,
  '6. Pressing join twice does not give a second waiting spot'
);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}';
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'waiting'::public.registration_status,
  '7. Third student joins the waiting list'
);
select is(
  public.waiting_position('00000000-0000-0000-0000-0000000000e1'),
  2,
  '8. Third student is position 2 in line'
);

-- 9-10. Counts
select is(public.event_registered_count('00000000-0000-0000-0000-0000000000e1'), 1, '9. Registered count is 1');
select is(public.event_waiting_count('00000000-0000-0000-0000-0000000000e1'), 2, '10. Waiting count is 2');

-- 11-13. b1 cancels -> b2 is promoted automatically and gets notified
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(
  (public.cancel_registration('00000000-0000-0000-0000-0000000000e1')).status,
  'cancelled'::public.registration_status,
  '11. First student cancels'
);

reset role;
select is(
  (select status from public.registrations where event_id = '00000000-0000-0000-0000-0000000000e1' and user_id = '00000000-0000-0000-0000-0000000000b2'),
  'registered'::public.registration_status,
  '12. Oldest waiting student (b2) is promoted to registered'
);
select is(
  (select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000b2' and kind = 'waitlist_promoted'),
  1,
  '13. Promoted student receives waitlist_promoted alert'
);

-- 14. Waiting student ticket scan returns on_waiting_list
update public.events set starts_at = now() - interval '10 minutes' where id = '00000000-0000-0000-0000-0000000000e1';
select set_config(
  'test.b3_ticket',
  (select ticket_code from public.registrations where event_id = '00000000-0000-0000-0000-0000000000e1' and user_id = '00000000-0000-0000-0000-0000000000b3'),
  true
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select throws_ok(
  $$ select public.check_in_by_ticket('00000000-0000-0000-0000-0000000000e1', current_setting('test.b3_ticket')) $$,
  '22023', 'on_waiting_list',
  '14. Scanning a waiting student returns on_waiting_list'
);

-- 15-17. Host cannot set invalid seat_limit, raising seat_limit promotes b3
reset role;
update public.events set starts_at = now() + interval '2 hours' where id = '00000000-0000-0000-0000-0000000000e1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select throws_ok(
  $$ select public.update_event('00000000-0000-0000-0000-0000000000e1', jsonb_build_object(
    'title', 'Small Lab', 'description', '', 'venue', 'Lab 1',
    'starts_at', (now() + interval '2 hours')::text,
    'ends_at', (now() + interval '4 hours')::text,
    'seat_limit', 0
  )) $$,
  '22023', 'invalid_seat_limit',
  '15. Host cannot set seat_limit to 0'
);
select ok(
  (public.update_event('00000000-0000-0000-0000-0000000000e1', jsonb_build_object(
    'title', 'Small Lab', 'description', '', 'venue', 'Lab 1',
    'starts_at', (now() + interval '2 hours')::text,
    'ends_at', (now() + interval '4 hours')::text,
    'seat_limit', 2
  ))).seat_limit = 2,
  '16. Host raises seat_limit to 2'
);

reset role;
select is(
  (select status from public.registrations where event_id = '00000000-0000-0000-0000-0000000000e1' and user_id = '00000000-0000-0000-0000-0000000000b3'),
  'registered'::public.registration_status,
  '17. Raising seat_limit promotes b3 from waiting list'
);

-- 18-21. Verify T25 & T28 guards work together with T31
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated"}';
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'waiting'::public.registration_status,
  '18. b4 joins waiting list once 2/2 seats are full'
);

reset role;
update public.events set starts_at = now() - interval '10 minutes' where id = '00000000-0000-0000-0000-0000000000e1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select set_config('test.screen_code', public.get_checkin_code('00000000-0000-0000-0000-0000000000e1'), true);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select public.self_check_in('00000000-0000-0000-0000-0000000000e1', current_setting('test.screen_code'));
select throws_ok(
  $$ select public.cancel_registration('00000000-0000-0000-0000-0000000000e1') $$,
  '22023', 'already_checked_in',
  '19. Mode B checked-in student b2 cannot cancel (T28 guard preserved)'
);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated"}';
select throws_ok(
  $$ select public.self_check_in('00000000-0000-0000-0000-0000000000e1', current_setting('test.screen_code')) $$,
  '22023', 'on_waiting_list',
  '20. Waiting student self-check-in using valid slot code returns on_waiting_list'
);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b5","role":"authenticated"}';
select throws_ok(
  $$ select public.register_for_event('00000000-0000-0000-0000-0000000000e1') $$,
  '42501', 'registration_details_missing',
  '21. Short-signed student missing registration details is blocked (T25 guard preserved)'
);

reset role;
select * from finish();
rollback;
