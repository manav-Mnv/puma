-- T31 — Seat limit and FIFO waiting list.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'host@paruluniversity.ac.in', now(), '{"full_name":"Prof. Host"}'),
  ('00000000-0000-0000-0000-0000000000s1', 's1@paruluniversity.ac.in', now(), '{"full_name":"Student 1"}'),
  ('00000000-0000-0000-0000-0000000000s2', 's2@paruluniversity.ac.in', now(), '{"full_name":"Student 2"}'),
  ('00000000-0000-0000-0000-0000000000s3', 's3@paruluniversity.ac.in', now(), '{"full_name":"Student 3"}'),
  ('00000000-0000-0000-0000-0000000000s4', 's4@paruluniversity.ac.in', now(), '{"full_name":"Student 4"}');

update public.profiles set role = 'faculty' where id = '00000000-0000-0000-0000-0000000000f1';
update public.profiles
set student_id = '25UG10000' || right(id::text, 1),
    institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '987654321' || right(id::text, 1), gender = 'female',
    residence = 'hosteller', personal_email = right(id::text, 2) || '@gmail.com',
    consent_at = now(), onboarded_at = now()
where id in (
  '00000000-0000-0000-0000-0000000000s1',
  '00000000-0000-0000-0000-0000000000s2',
  '00000000-0000-0000-0000-0000000000s3',
  '00000000-0000-0000-0000-0000000000s4'
);

insert into public.events (id, title, venue, starts_at, ends_at, creator_id, creator_role, status, is_verified, seat_limit)
values
  ('00000000-0000-0000-0000-0000000000e1', 'Small Lab', 'Lab 1', now() + interval '2 hours',
   now() + interval '4 hours', '00000000-0000-0000-0000-0000000000f1', 'faculty', 'published', true, 1),
  ('00000000-0000-0000-0000-0000000000e2', 'Open Talk', 'Hall 1', now() + interval '2 hours',
   now() + interval '4 hours', '00000000-0000-0000-0000-0000000000f1', 'faculty', 'published', true, null);

set local role authenticated;

-- Unlimited event still registers normally
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000s1","role":"authenticated"}';
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e2')).status,
  'registered'::public.registration_status,
  'Unlimited event registers student normally'
);

-- Seat limit = 1: s1 gets the seat, pressing twice stays registered
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'registered'::public.registration_status,
  'First student gets the single seat'
);
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'registered'::public.registration_status,
  'Pressing register twice is idempotent'
);

-- s2 and s3 join the waiting list in order
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000s2","role":"authenticated"}';
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'waiting'::public.registration_status,
  'Second student joins the waiting list'
);
select is(
  public.waiting_position('00000000-0000-0000-0000-0000000000e1'),
  1,
  'Second student is position 1 in line'
);
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'waiting'::public.registration_status,
  'Pressing join twice does not give a second waiting spot'
);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000s3","role":"authenticated"}';
select is(
  (public.register_for_event('00000000-0000-0000-0000-0000000000e1')).status,
  'waiting'::public.registration_status,
  'Third student joins the waiting list'
);
select is(
  public.waiting_position('00000000-0000-0000-0000-0000000000e1'),
  2,
  'Third student is position 2 in line'
);

select is(public.event_registered_count('00000000-0000-0000-0000-0000000000e1'), 1, 'Registered count is 1');
select is(public.event_waiting_count('00000000-0000-0000-0000-0000000000e1'), 2, 'Waiting count is 2');

-- s1 cancels -> s2 is promoted automatically and gets notified
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000s1","role":"authenticated"}';
select is(
  (public.cancel_registration('00000000-0000-0000-0000-0000000000e1')).status,
  'cancelled'::public.registration_status,
  'First student cancels'
);

reset role;
select is(
  (select status from public.registrations where event_id = '00000000-0000-0000-0000-0000000000e1' and user_id = '00000000-0000-0000-0000-0000000000s2'),
  'registered'::public.registration_status,
  'Oldest waiting student (s2) is promoted to registered'
);
select is(
  (select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000s2' and kind = 'waitlist_promoted'),
  1,
  'Promoted student receives waitlist_promoted alert'
);

-- Host cannot lower seat_limit below registered, can raise it to promote s3
update public.events set starts_at = now() - interval '10 minutes' where id = '00000000-0000-0000-0000-0000000000e1';
select set_config(
  'test.s3_ticket',
  (select ticket_code from public.registrations where event_id = '00000000-0000-0000-0000-0000000000e1' and user_id = '00000000-0000-0000-0000-0000000000s3'),
  true
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select throws_ok(
  $$ select public.check_in_by_ticket('00000000-0000-0000-0000-0000000000e1', current_setting('test.s3_ticket')) $$,
  '22023', 'on_waiting_list',
  'Scanning a waiting student returns on_waiting_list'
);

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
  'Host cannot set seat_limit to 0'
);
select ok(
  (public.update_event('00000000-0000-0000-0000-0000000000e1', jsonb_build_object(
    'title', 'Small Lab', 'description', '', 'venue', 'Lab 1',
    'starts_at', (now() + interval '2 hours')::text,
    'ends_at', (now() + interval '4 hours')::text,
    'seat_limit', 2
  ))).seat_limit = 2,
  'Host raises seat_limit to 2'
);

reset role;
select is(
  (select status from public.registrations where event_id = '00000000-0000-0000-0000-0000000000e1' and user_id = '00000000-0000-0000-0000-0000000000s3'),
  'registered'::public.registration_status,
  'Raising seat_limit promotes s3 from waiting list'
);

select * from finish();
rollback;
