-- T29 — Event check-in helpers: scoped scanner access, max 10, expiry, audit log, notifications.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'host@paruluniversity.ac.in', now(), '{"full_name":"Prof. Host"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'helper@paruluniversity.ac.in', now(), '{"full_name":"Helper One"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'stud@paruluniversity.ac.in', now(), '{"full_name":"Asha Patel"}');

update public.profiles set role = 'faculty' where id = '00000000-0000-0000-0000-0000000000f1';
update public.profiles
set student_id = '25UG200001', institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9876543211', residence = 'hosteller', personal_email = 'helper@gmail.com',
    consent_at = now(), onboarded_at = now()
where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles
set student_id = '25UG200002', institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9876543212', residence = 'hosteller', personal_email = 'asha@gmail.com',
    consent_at = now(), onboarded_at = now()
where id = '00000000-0000-0000-0000-0000000000b1';

insert into public.events (id, title, venue, starts_at, ends_at, creator_id, creator_role, status, is_verified)
values
  ('00000000-0000-0000-0000-0000000000e1', 'Live Workshop', 'Lab 1', now() - interval '30 minutes',
   now() + interval '1 hour', '00000000-0000-0000-0000-0000000000f1', 'faculty', 'published', true),
  ('00000000-0000-0000-0000-0000000000e2', 'Other Workshop', 'Lab 2', now() - interval '30 minutes',
   now() + interval '1 hour', '00000000-0000-0000-0000-0000000000f1', 'faculty', 'published', true);

insert into public.registrations (event_id, user_id, ticket_code) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', 'helperticket1'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000b1', 'helperticket2');

-- Create 10 extra students to test the max-10 helper cap
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000001' || lpad(g::text, 2, '0'))::uuid,
       'cap' || g || '@paruluniversity.ac.in', now(), '{"full_name":"Cap Student"}'
from generate_series(1, 10) g;

update public.profiles
set student_id = '25UG3000' || lpad(right(id::text, 2), 2, '0'),
    institute_id = 1, consent_at = now(), onboarded_at = now()
where parul_email like 'cap%@paruluniversity.ac.in';

set local role authenticated;

-- Student cannot add a helper
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$ select public.add_event_helper('00000000-0000-0000-0000-0000000000e1', '25UG200001') $$,
  '42501', 'not_event_organizer', 'Student cannot add a helper'
);

-- Host adds helper by student ID (case/space insensitive)
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select is(
  public.add_event_helper('00000000-0000-0000-0000-0000000000e1', ' 25ug200001 ') ->> 'already',
  'false', 'Host adds helper by student ID'
);
select is(
  public.add_event_helper('00000000-0000-0000-0000-0000000000e1', '25UG200001') ->> 'already',
  'true', 'Adding the same helper twice is idempotent'
);
select is(
  (select count(*)::int from public.event_helpers_list('00000000-0000-0000-0000-0000000000e1')),
  1, 'Host sees 1 helper in event_helpers_list'
);

-- Check notification + change_log
reset role;
select is(
  (select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a1' and kind = 'helper_added' and link = '/event/00000000-0000-0000-0000-0000000000e1'),
  1, 'Helper receives alert linking to the event'
);
select is(
  (select count(*)::int from public.change_log where action = 'helper_added' and target_id = '00000000-0000-0000-0000-0000000000e1' and person_id = '00000000-0000-0000-0000-0000000000a1'),
  1, 'Adding a helper is written to change_log'
);

-- Helper powers on e1 vs refusal everywhere else
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select ok(public.can_check_in('00000000-0000-0000-0000-0000000000e1'), 'can_check_in is true for helper while check-in is open');
select ok(not public.can_check_in('00000000-0000-0000-0000-0000000000e2'), 'can_check_in is false for another event');
select ok(not public.is_event_organizer('00000000-0000-0000-0000-0000000000e1'), 'is_event_organizer stays false for helper');

select is(
  public.check_in_by_ticket('00000000-0000-0000-0000-0000000000e1', 'helperticket1') ->> 'status',
  'ok', 'Helper can scan ticket for assigned event'
);
select is(
  public.check_in_by_ticket('00000000-0000-0000-0000-0000000000e1', 'helperticket1') ->> 'status',
  'already', 'Scanning the same ticket twice only saves one check-in'
);
select is(public.event_checked_in_count('00000000-0000-0000-0000-0000000000e1'), 1, 'Helper can see checked-in count for assigned event');

select throws_ok(
  $$ select public.check_in_by_ticket('00000000-0000-0000-0000-0000000000e2', 'helperticket2') $$,
  '42501', 'not_event_organizer', 'Helper is refused for another event'
);
select throws_ok(
  $$ select * from public.event_roster('00000000-0000-0000-0000-0000000000e1') $$,
  '42501', 'not_event_organizer', 'Helper cannot download student roster'
);
select throws_ok(
  $$ select public.get_checkin_code('00000000-0000-0000-0000-0000000000e1') $$,
  '42501', 'not_event_organizer', 'Helper cannot read projector code'
);
select throws_ok(
  $$ select public.cancel_event('00000000-0000-0000-0000-0000000000e1') $$,
  '42501', 'not_event_organizer', 'Helper cannot cancel event'
);

-- Expired window denies helper
reset role;
update public.events set ends_at = now() - interval '3 hours', starts_at = now() - interval '5 hours'
where id = '00000000-0000-0000-0000-0000000000e1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select ok(not public.can_check_in('00000000-0000-0000-0000-0000000000e1'), 'Helper access ends when check-in closes (2h after end)');

-- Re-open event, remove helper -> refused at next scan + logged
reset role;
update public.events set starts_at = now() - interval '30 minutes', ends_at = now() + interval '1 hour'
where id = '00000000-0000-0000-0000-0000000000e1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select lives_ok(
  $$ select public.remove_event_helper('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1') $$,
  'Host removes helper'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$ select public.check_in_by_ticket('00000000-0000-0000-0000-0000000000e1', 'helperticket1') $$,
  '42501', 'not_event_organizer', 'Removed helper is refused at the next scan'
);

-- Max 10 helpers cap
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select lives_ok(
  $$
    select public.add_event_helper('00000000-0000-0000-0000-0000000000e1', '25UG3000' || lpad(g::text, 2, '0'))
    from generate_series(1, 10) g
  $$,
  'Host can add up to 10 helpers'
);
select throws_ok(
  $$ select public.add_event_helper('00000000-0000-0000-0000-0000000000e1', '25UG200001') $$,
  '22023', 'helper_limit_reached', 'Adding an 11th helper is rejected'
);

select * from finish();
rollback;
