-- T28: rotating Mode B code (~20s blocks, ~60s grace), block cancel after check-in,
-- and AD re-approval on title/venue/time changes to approved club events.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid, 'p' || k || '@paruluniversity.ac.in', now(), jsonb_build_object('name', 'User ' || k)
from unnest(array['01','02','03','04','05','06','c1','f1','a1']) k;

insert into public.departments (institute_id, name) values (1, 'AI');
update public.profiles
set student_id = '25UG0000' || right(id::text, 2), institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9876543210', personal_email = 's' || right(id::text, 2) || '@gmail.com',
    residence = 'hosteller', consent_at = now(), onboarded_at = now()
where right(id::text, 2) ~ '^0[1-6]$';
update public.profiles set role = 'faculty' where right(id::text, 2) = 'f1';
update public.profiles set role = 'ad', department_id = (select id from public.departments where name = 'AI')
where right(id::text, 2) = 'c1';
update public.profiles set role = 'admin' where right(id::text, 2) = 'a1';

create function pg_temp.pid(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || k)::uuid $$;
create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.pid(k)::text, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.slot_code(p_event_id uuid, p_offset bigint default 0) returns text language sql security definer as $$
  select public.checkin_code_for_slot(
    (select checkin_code from public.events where id = p_event_id),
    floor(extract(epoch from now()) / 20)::bigint + p_offset
  );
$$;

-- Create an approved club (team 01, 02) and one live club event + one faculty event.
insert into public.clubs (id, name, description, department_id, lead_id, status)
values ('00000000-0000-0000-0000-000000000c01', 'AI Guild', 'Builds', (select id from public.departments where name = 'AI'), pg_temp.pid('01'), 'approved');
insert into public.club_members (club_id, user_id, is_team) values
  ('00000000-0000-0000-0000-000000000c01', pg_temp.pid('01'), true),
  ('00000000-0000-0000-0000-000000000c01', pg_temp.pid('02'), true);

insert into public.events (id, title, description, venue, starts_at, ends_at, department_id, creator_id, creator_role, organizer_name, club_id, status, is_verified, checkin_code)
values
  ('00000000-0000-0000-0000-000000000e01', 'Guild Lab', 'Initial', 'Room 101', now() - interval '15 minutes', now() + interval '2 hours',
   (select id from public.departments where name = 'AI'), pg_temp.pid('01'), 'club_lead', 'AI Guild', '00000000-0000-0000-0000-000000000c01', 'published', true, 'secret-one'),
  ('00000000-0000-0000-0000-000000000e02', 'Faculty Talk', 'Talk', 'Auditorium', now() + interval '1 day', now() + interval '1 day 2 hours',
   null, pg_temp.pid('f1'), 'faculty', 'User f1', null, 'published', true, 'secret-two');

insert into public.registrations (event_id, user_id, ticket_code) values
  ('00000000-0000-0000-0000-000000000e01', pg_temp.pid('03'), 'tkt03'),
  ('00000000-0000-0000-0000-000000000e01', pg_temp.pid('04'), 'tkt04'),
  ('00000000-0000-0000-0000-000000000e01', pg_temp.pid('05'), 'tkt05'),
  ('00000000-0000-0000-0000-000000000e01', pg_temp.pid('06'), 'tkt06');

create temp table code_box (key text primary key, val text);
create function pg_temp.put(k text, v text) returns text language sql security definer as $$
  insert into code_box values (k, v) on conflict (key) do update set val = excluded.val returning val;
$$;
create function pg_temp.get(k text) returns text language sql security definer as $$
  select val from code_box where key = k;
$$;

select pg_temp.put('now', pg_temp.slot_code('00000000-0000-0000-0000-000000000e01', 0));
select pg_temp.put('m2', pg_temp.slot_code('00000000-0000-0000-0000-000000000e01', -2));
select pg_temp.put('m3', pg_temp.slot_code('00000000-0000-0000-0000-000000000e01', -3));

-- 1. Helper cannot be called directly by students ----------------------------
set local role authenticated;
select pg_temp.act_as('03');
select throws_ok($$ select public.checkin_code_for_slot('secret-one', 1) $$, '42501', null,
  '1. Students cannot call the slot hash helper directly');

-- 2-6. Rotating code + 60s grace window + expired & wrong rejection ----------
select pg_temp.act_as('01');
select ok(public.get_checkin_code('00000000-0000-0000-0000-000000000e01') ~ '^[0-9a-f]{16}$'
          and public.get_checkin_code('00000000-0000-0000-0000-000000000e01') <> 'secret-one',
  '2. Organizer gets a hashed 20s slot code instead of the raw secret');

select pg_temp.act_as('03');
select is(public.self_check_in('00000000-0000-0000-0000-000000000e01', pg_temp.get('m2')) ->> 'status', 'ok',
  '3. Two slots earlier (~40s-60s) still gets slow phones checked in');

select pg_temp.act_as('04');
select is(public.self_check_in('00000000-0000-0000-0000-000000000e01', pg_temp.slot_code('00000000-0000-0000-0000-000000000e01', -1)) ->> 'status', 'ok',
  '4. One slot earlier (~20s-40s) checks in cleanly');

select pg_temp.act_as('05');
select throws_ok($$ select public.self_check_in('00000000-0000-0000-0000-000000000e01', pg_temp.get('m3')) $$,
  '22023', 'checkin_code_expired', '5. Three slots earlier (~60s+) is rejected as expired');
select throws_ok($$ select public.self_check_in('00000000-0000-0000-0000-000000000e01', 'not-a-code') $$,
  '22023', 'invalid_checkin_code', '6. Random wrong code returns invalid_checkin_code');

-- 7-9. Manual rotation immediately invalidates old secret's current code -----
select pg_temp.act_as('01');
select isnt(public.get_checkin_code('00000000-0000-0000-0000-000000000e01', true), pg_temp.get('now'),
  '7. Manual rotate generates a new code immediately');

select pg_temp.act_as('05');
select throws_ok($$ select public.self_check_in('00000000-0000-0000-0000-000000000e01', pg_temp.get('now')) $$,
  '22023', 'invalid_checkin_code', '8. Pre-rotate code is invalidated immediately');

select pg_temp.act_as('01');
select pg_temp.put('now', public.get_checkin_code('00000000-0000-0000-0000-000000000e01'));
select pg_temp.act_as('05');
select is(public.self_check_in('00000000-0000-0000-0000-000000000e01', pg_temp.get('now')) ->> 'status', 'ok',
  '9. Newly rotated code works right away');

-- 10-13. Cancellation blocked once checked in ------------------------------
select pg_temp.act_as('06');
select lives_ok($$ select public.cancel_registration('00000000-0000-0000-0000-000000000e01') $$,
  '10. Unchecked-in student can still cancel');
select lives_ok($$ select public.register_for_event('00000000-0000-0000-0000-000000000e01') $$,
  '11. Unchecked-in student can re-register');

select pg_temp.act_as('03');
select throws_ok($$ select public.cancel_registration('00000000-0000-0000-0000-000000000e01') $$,
  '22023', 'already_checked_in', '12. Mode B self checked-in student cannot cancel');

select pg_temp.act_as('01');
select public.check_in_by_ticket('00000000-0000-0000-0000-000000000e01', 'tkt06');
select pg_temp.act_as('06');
select throws_ok($$ select public.cancel_registration('00000000-0000-0000-0000-000000000e01') $$,
  '22023', 'already_checked_in', '13. Mode A checked-in student cannot cancel either');

-- 14-24. AD re-approval on title, venue, or time change for club events ------
reset role;
truncate public.notifications;
set local role authenticated;

select pg_temp.act_as('02');
select is((public.update_event('00000000-0000-0000-0000-000000000e01', jsonb_build_object(
    'title', 'Guild Lab', 'description', 'Updated copy only', 'venue', 'Room 101',
    'starts_at', now() - interval '15 minutes', 'ends_at', now() + interval '2 hours'
  ))).status::text, 'published',
  '14. Description-only edit keeps club event published');

select is((select status::text || ',' || is_verified::text from public.update_event('00000000-0000-0000-0000-000000000e01', jsonb_build_object(
    'title', 'Guild Lab', 'description', 'Updated copy only', 'venue', 'Room 202',
    'starts_at', now() - interval '15 minutes', 'ends_at', now() + interval '2 hours'
  ))), 'pending,false',
  '15. Venue change sends published club event back to pending and unverified');

select pg_temp.act_as('f1');
select is((select count(*)::int from public.event_feed where id = '00000000-0000-0000-0000-000000000e01'), 0,
  '16. Unregistered outsiders cannot see the re-pending club event');

select pg_temp.act_as('03');
select is((select count(*)::int from public.event_feed where id = '00000000-0000-0000-0000-000000000e01' and venue = 'Room 202'), 1,
  '17. Already-registered student still sees their event and ticket while AD reviews');

select pg_temp.act_as('c1');
select is((select count(*)::int from public.review_queue() where kind = 'event' and id = '00000000-0000-0000-0000-000000000e01'), 1,
  '18. Re-pending club event appears in department AD review queue');

reset role;
select is((select count(*)::int from public.notifications where user_id = pg_temp.pid('c1') and kind = 'request'), 1,
  '19. Department AD receives a fresh review notification');
set local role authenticated;
select pg_temp.act_as('c1');
select public.decide_request('event', '00000000-0000-0000-0000-000000000e01', true);
select is((select status::text || ',' || is_verified::text from public.event_feed where id = '00000000-0000-0000-0000-000000000e01'), 'published,true',
  '20. AD approval republishes and re-verifies the club event');

select pg_temp.act_as('01');
select is((public.update_event('00000000-0000-0000-0000-000000000e01', jsonb_build_object(
    'title', 'Guild Lab 2', 'description', 'Updated copy only', 'venue', 'Room 202',
    'starts_at', now() - interval '15 minutes', 'ends_at', now() + interval '2 hours'
  ))).status::text, 'pending',
  '21. Title change sends published club event back to pending');

select pg_temp.act_as('c1');
select lives_ok($$ select public.decide_request('event', '00000000-0000-0000-0000-000000000e01', true) $$,
  '22. AD re-approves after title change');

select pg_temp.act_as('01');
select is((public.update_event('00000000-0000-0000-0000-000000000e01', jsonb_build_object(
    'title', 'Guild Lab 2', 'description', 'Updated copy only', 'venue', 'Room 202',
    'starts_at', now() - interval '15 minutes', 'ends_at', now() + interval '3 hours'
  ))).status::text, 'pending',
  '23. End-time change sends published club event back to pending');

select pg_temp.act_as('f1');
select is((public.update_event('00000000-0000-0000-0000-000000000e02', jsonb_build_object(
    'title', 'Faculty Talk Renamed', 'description', 'New desc', 'venue', 'Hall B',
    'starts_at', now() + interval '2 days', 'ends_at', now() + interval '2 days 2 hours'
  ))).status::text, 'published',
  '24. Non-club faculty event stays published on title/venue/time changes');

reset role;
select * from finish();
rollback;
