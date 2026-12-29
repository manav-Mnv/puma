-- #93 (P1): Once an organizer completes an event, door scans, helpers, and self check-in lock.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'lock_host@paruluniversity.ac.in', now(), '{"name":"Host"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'lock_help@paruluniversity.ac.in', now(), '{"name":"Helper"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'lock_s1@paruluniversity.ac.in', now(), '{"name":"Student 1"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'lock_s2@paruluniversity.ac.in', now(), '{"name":"Student 2"}');

update public.profiles set role = 'faculty', institute_id = 1, consent_at = now(), onboarded_at = now(),
  is_staff = true, staff_mis_id = 'EMP930', designation = 'Prof', phone = '9876543210', personal_email = 'lh@gmail.com'
where id = '00000000-0000-0000-0000-0000000000f1';

update public.profiles set student_id = case right(id::text, 2)
  when 'a1' then '25UG930001'
  when 'b1' then '25UG930002'
  else '25UG930003' end,
  institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
  phone = '9876543211', residence = 'hosteller', consent_at = now(), onboarded_at = now()
where right(id::text, 2) in ('a1', 'b1', 'b2');

insert into public.events (id, title, venue, starts_at, ends_at, creator_id, creator_role, status, is_verified, checkin_code)
values (
  'eeeeeeee-0000-0000-0000-000000000093', 'Lock Workshop', 'Hall 1',
  now() - interval '30 minutes', now() + interval '1 hour',
  '00000000-0000-0000-0000-0000000000f1', 'faculty', 'published', true, 'secret93'
);

insert into public.registrations (id, event_id, user_id, ticket_code, status) values
  ('bbbbbbbb-0000-0000-0000-000000000091', 'eeeeeeee-0000-0000-0000-000000000093', '00000000-0000-0000-0000-0000000000b1', 'locktkt1', 'registered'),
  ('bbbbbbbb-0000-0000-0000-000000000092', 'eeeeeeee-0000-0000-0000-000000000093', '00000000-0000-0000-0000-0000000000b2', 'locktkt2', 'registered');

insert into public.attendance (registration_id, mode)
values ('bbbbbbbb-0000-0000-0000-000000000091', 'scan');

insert into public.event_helpers (event_id, user_id, added_by)
values ('eeeeeeee-0000-0000-0000-000000000093', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1');

create temp table code_box (code text);
insert into code_box select public.checkin_code_for_slot('secret93', floor(extract(epoch from now()) / 20)::bigint);
grant select on code_box to authenticated;

set local role authenticated;

-- Host finishes the event
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select lives_ok($$ select public.complete_event('eeeeeeee-0000-0000-0000-000000000093') $$, 'Host marks live event completed');
select ok(public.can_check_in('eeeeeeee-0000-0000-0000-000000000093'), 'Organizer retains stats read access after completion');

-- Helper access ends on completion
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select ok(not public.can_check_in('eeeeeeee-0000-0000-0000-000000000093'), 'Helper check-in permission turns false once event completes');

-- Organizer cannot scan a late ticket after completion
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select throws_ok(
  $$ select public.check_in_by_ticket('eeeeeeee-0000-0000-0000-000000000093', 'locktkt2') $$,
  '22023', 'event_ended', 'Ticket scan is refused once event is completed'
);

-- Student cannot self check-in with valid rotating code after completion
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok(
  $$ select public.self_check_in('eeeeeeee-0000-0000-0000-000000000093', (select code from code_box)) $$,
  '22023', 'event_ended', 'Self check-in is refused once event is completed'
);

reset role;
select is(
  (select count(*)::int from public.attendance a join public.registrations r on r.id = a.registration_id where r.event_id = 'eeeeeeee-0000-0000-0000-000000000093'),
  1,
  'Attendance stays locked at 1 after completion'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select is(public.complete_event('eeeeeeee-0000-0000-0000-000000000093') ->> 'issued', '0', 'Re-running complete_event stays idempotent');

select * from finish();
rollback;
