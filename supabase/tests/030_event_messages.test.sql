-- T64: organiser messages to everyone registered, daily limit, logging and who is refused.
begin;
create extension if not exists pgtap with schema extensions;
select plan(71);

-- 01, 02 registered on e1; 03 waiting; 04 cancelled; 05 unregistered;
-- 06 coordinator; 07 volunteer; 08 assigned event_admin;
-- 09, 10 club team on club cb / event e8 (in university dept T64 Hub);
-- 11 disposable event_admin on e9 (deleted to test on delete set null);
-- f1 faculty creator; f2 uninvolved faculty;
-- c1 Alpha admin, c2 institute 1 admin, c3 institute 2 admin, c4 Beta admin, c5 Hub admin;
-- a1 university admin; 50 super admin.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid,
       't64p' || k || '@paruluniversity.ac.in', now(),
       jsonb_build_object('name', 'Person ' || k)
from unnest(array['01','02','03','04','05','06','07','08','09','10','11',
                  'f1','f2','c1','c2','c3','c4','c5','a1','50']) k;

insert into public.departments (institute_id, name) values (1, 'T64 Alpha'), (1, 'T64 Beta');
insert into public.departments (institute_id, name) values (null, 'T64 Hub');

update public.profiles
set student_id = '25UG6400' || right(id::text, 2), institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '9000000010', personal_email = 't64x' || right(id::text, 2) || '@gmail.com',
    residence = 'hosteller', consent_at = now(), onboarded_at = now()
where right(id::text, 2) in ('01','02','03','04','05','06','07','08','09','10','11');

update public.profiles
set role = 'faculty', is_staff = true, staff_mis_id = 'EMP64' || upper(right(id::text, 2)),
    designation = 'Prof', institute_id = 1, phone = '9876543210',
    personal_email = 't64x' || right(id::text, 2) || '@gmail.com', consent_at = now(), onboarded_at = now()
where right(id::text, 2) in ('f1','f2','c1','c2','c3','c4','c5');

update public.profiles set role = 'ad' where right(id::text, 2) in ('c1','c2','c3','c4','c5');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-000000000050';

create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || k, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.id(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || k)::uuid $$;
create function pg_temp.dept(n text) returns smallint language sql security definer as $$ select id from public.departments where name = n $$;

insert into public.admin_scopes (user_id, department_id) values
  (pg_temp.id('c1'), pg_temp.dept('T64 Alpha')),
  (pg_temp.id('c4'), pg_temp.dept('T64 Beta')),
  (pg_temp.id('c5'), pg_temp.dept('T64 Hub'));
insert into public.admin_scopes (user_id, institute_id) values
  (pg_temp.id('c2'), 1),
  (pg_temp.id('c3'), 2);

insert into public.clubs (id, name, description, department_id, lead_id, status)
values (pg_temp.id('cb'), 'T64 Hub Club', 'Test club', pg_temp.dept('T64 Hub'), pg_temp.id('09'), 'approved');
insert into public.club_members (club_id, user_id, is_team) values
  (pg_temp.id('cb'), pg_temp.id('09'), true),
  (pg_temp.id('cb'), pg_temp.id('10'), true)
on conflict (club_id, user_id) do update set is_team = true;

insert into public.events (id, title, venue, starts_at, ends_at, department_id, institute_id, club_id, creator_id, creator_role, status, is_verified)
select pg_temp.id(k), 'T64 Event ' || k, 'Hall 1', now() + interval '1 day', now() + interval '1 day 2 hours',
       pg_temp.dept(d), inst::smallint, case when c is not null then pg_temp.id(c) end,
       pg_temp.id(cr), case when c is not null then 'club_lead'::public.app_role else 'faculty'::public.app_role end, s::public.event_status, s in ('published', 'completed')
from (values
  ('e1', 'T64 Alpha', null, null, 'f1', 'published'),
  ('e2', 'T64 Alpha', null, null, 'f1', 'draft'),
  ('e3', 'T64 Alpha', null, null, 'f1', 'pending'),
  ('e4', 'T64 Alpha', null, null, 'f1', 'completed'),
  ('e5', 'T64 Alpha', null, null, 'f1', 'cancelled'),
  ('e6', 'T64 Alpha', null, null, 'f1', 'published'),
  ('e7', 'T64 Alpha', null, null, 'f1', 'rejected'),
  ('e8', 'T64 Hub', null, 'cb', '09', 'published'),
  ('e9', 'T64 Alpha', null, null, 'f1', 'published')
) v(k, d, inst, c, cr, s);

insert into public.event_helpers (event_id, user_id, added_by, role) values
  (pg_temp.id('e1'), pg_temp.id('06'), pg_temp.id('f1'), 'coordinator'),
  (pg_temp.id('e1'), pg_temp.id('07'), pg_temp.id('f1'), 'volunteer'),
  (pg_temp.id('e1'), pg_temp.id('08'), pg_temp.id('f1'), 'event_admin'),
  (pg_temp.id('e9'), pg_temp.id('11'), pg_temp.id('f1'), 'event_admin');

insert into public.registrations (event_id, user_id, status, waiting_since, waiting_seq) values
  (pg_temp.id('e1'), pg_temp.id('01'), 'registered', null, null),
  (pg_temp.id('e1'), pg_temp.id('02'), 'registered', null, null),
  (pg_temp.id('e1'), pg_temp.id('03'), 'waiting', now(), 1),
  (pg_temp.id('e1'), pg_temp.id('04'), 'cancelled', null, null),
  (pg_temp.id('e6'), pg_temp.id('03'), 'waiting', now(), 2),
  (pg_temp.id('e6'), pg_temp.id('04'), 'cancelled', null, null),
  (pg_temp.id('e8'), pg_temp.id('01'), 'registered', null, null),
  (pg_temp.id('e9'), pg_temp.id('01'), 'registered', null, null);

-- Seed 3 messages sent at 23:59 IST yesterday on e8 to verify the India calendar day rollover.
insert into public.event_messages (event_id, sender_id, title, body, recipient_count, sent_at)
select pg_temp.id('e8'), pg_temp.id('09'), 'Old ' || n, 'Yesterday body ' || n, 1,
       ((now() at time zone 'Asia/Kolkata')::date::timestamp - interval '1 minute') at time zone 'Asia/Kolkata'
from generate_series(1, 3) n;

-- ---------------------------------------------------------------------------
-- 1. Schema, RLS and permissions (15 tests)
-- ---------------------------------------------------------------------------
select is((select relrowsecurity from pg_class where oid = 'public.event_messages'::regclass), true, 'RLS is enabled on event_messages');
select ok(not has_table_privilege('anon', 'public.event_messages', 'select'), 'anon cannot select event_messages');
select ok(not has_table_privilege('anon', 'public.event_messages', 'insert'), 'anon cannot insert event_messages');
select ok(has_table_privilege('authenticated', 'public.event_messages', 'select'), 'authenticated has select (restricted by RLS)');
select ok(not has_table_privilege('authenticated', 'public.event_messages', 'insert')
          and not has_table_privilege('authenticated', 'public.event_messages', 'update')
          and not has_table_privilege('authenticated', 'public.event_messages', 'delete'),
  'authenticated has no direct write privilege on event_messages');
select ok(not has_function_privilege('anon', 'public.can_read_event_messages(uuid)', 'execute'), 'anon cannot call can_read_event_messages');
select ok(not has_function_privilege('anon', 'public.event_messages_list(uuid)', 'execute'), 'anon cannot call event_messages_list');
select ok(not has_function_privilege('anon', 'public.send_event_message(uuid, text, text)', 'execute'), 'anon cannot call send_event_message');
select ok(has_function_privilege('authenticated', 'public.can_read_event_messages(uuid)', 'execute'), 'authenticated can call can_read_event_messages');
select ok(has_function_privilege('authenticated', 'public.event_messages_list(uuid)', 'execute'), 'authenticated can call event_messages_list');
select ok(has_function_privilege('authenticated', 'public.send_event_message(uuid, text, text)', 'execute'), 'authenticated can call send_event_message');
select ok(not has_function_privilege('public', 'public.can_read_event_messages(uuid)', 'execute'), 'public cannot call can_read_event_messages');
select ok(not has_function_privilege('public', 'public.event_messages_list(uuid)', 'execute'), 'public cannot call event_messages_list');
select ok(not has_function_privilege('public', 'public.send_event_message(uuid, text, text)', 'execute'), 'public cannot call send_event_message');
select throws_ok(
  format('insert into public.event_messages (event_id, sender_id, title, body, recipient_count) values (%L, %L, %L, %L, 0)',
         pg_temp.id('e1'), pg_temp.id('f1'), 'Bad count', 'Hello'),
  '23514', null, 'recipient_count must be above zero');

-- ---------------------------------------------------------------------------
-- 2. Refusals on send_event_message (23 tests)
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Hi all', 'Body'),
  '28000', 'not_authenticated', 'request with no user cannot send');

select pg_temp.act_as('01');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Hi all', 'Body'),
  '42501', 'not_event_organizer', 'registered student cannot send');
select pg_temp.act_as('03');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Hi all', 'Body'),
  '42501', 'not_event_organizer', 'waiting student cannot send');
select pg_temp.act_as('05');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Hi all', 'Body'),
  '42501', 'not_event_organizer', 'unregistered student cannot send');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('ff'), 'Hi all', 'Body'),
  '42501', 'not_event_organizer', 'random UUID gives permission error, not existence leak');
select pg_temp.act_as('06');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Hi all', 'Body'),
  '42501', 'not_event_organizer', 'coordinator cannot send');
select pg_temp.act_as('07');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Hi all', 'Body'),
  '42501', 'not_event_organizer', 'volunteer cannot send');
select pg_temp.act_as('f2');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Hi all', 'Body'),
  '42501', 'not_event_organizer', 'uninvolved faculty cannot send');
select pg_temp.act_as('c1');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Hi all', 'Body'),
  '42501', 'not_event_organizer', 'department admin who is not organiser cannot send');
select pg_temp.act_as('c2');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Hi all', 'Body'),
  '42501', 'not_event_organizer', 'institute admin who is not organiser cannot send');
select pg_temp.act_as('c3');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Hi all', 'Body'),
  '42501', 'not_event_organizer', 'other institute admin cannot send');

select pg_temp.act_as('a1');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('ff'), 'Hi all', 'Body'),
  'P0002', 'event_not_found', 'university admin gets event_not_found for missing event');

select pg_temp.act_as('f1');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e2'), 'Hi all', 'Body'),
  '22023', 'event_not_open', 'draft event refused');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e3'), 'Hi all', 'Body'),
  '22023', 'event_not_open', 'pending event refused');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e4'), 'Hi all', 'Body'),
  '22023', 'event_not_open', 'completed event refused');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e5'), 'Hi all', 'Body'),
  '22023', 'event_not_open', 'cancelled event refused');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e7'), 'Hi all', 'Body'),
  '22023', 'event_not_open', 'rejected event refused');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e6'), 'Hi all', 'Body'),
  '22023', 'no_recipients', 'event with only waiting and cancelled people is refused');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'a', 'Body'),
  '22023', 'invalid_message', 'too short title refused');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), repeat('x', 121), 'Body'),
  '22023', 'invalid_message', 'too long title refused');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Good title', '   '),
  '22023', 'invalid_message', 'blank body refused');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Good title', repeat('y', 1001)),
  '22023', 'invalid_message', 'too long body refused');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Good title', E'Bad\x07bell'),
  '22023', 'invalid_message', 'control character in body refused');

-- ---------------------------------------------------------------------------
-- 3. Sending, delivery, logging and daily limit (11 tests)
-- ---------------------------------------------------------------------------
select is(
  (select concat_ws('|', title, recipient_count)
   from public.send_event_message(pg_temp.id('e1'), E'  Room\n  changed  ', 'Meet in Hall 2 at 10 AM.')),
  'Room changed|2',
  'creator sends message, title whitespace collapses, recipient count matches registered only');

reset role;
select is(
  (select array_agg(right(user_id::text, 2) order by user_id)
   from public.notifications where kind = 'organizer_message' and link = '/event/' || pg_temp.id('e1')),
  array['01', '02'],
  'only registered students received inbox notifications (not waiting or cancelled)');
select is(
  (select concat_ws('|', title, body, critical::text)
   from public.notifications where kind = 'organizer_message' and user_id = pg_temp.id('01') limit 1),
  E'Room changed|T64 Event e1\nMeet in Hall 2 at 10 AM.|false',
  'notification carries title, event title + body, and non-critical priority');
select is(
  (select concat_ws('|', subject, details->>'recipients', details->>'title', (details ? 'body')::text)
   from public.change_log where action = 'event_message_sent' and target_id = pg_temp.id('e1') limit 1),
  'T64 Event e1|2|Room changed|false',
  'change log records recipient count and title without duplicating the message body');

set local role authenticated;
select pg_temp.act_as('08');
select is((public.send_event_message(pg_temp.id('e1'), 'Bring laptops', 'Chargers too.')).recipient_count, 2,
  'assigned event_admin can send message 2');
select pg_temp.act_as('a1');
select is((public.send_event_message(pg_temp.id('e1'), 'Doors open', 'Please arrive early.')).recipient_count, 2,
  'university admin can send message 3');
select pg_temp.act_as('f1');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Fourth try', 'Too many'),
  '22023', 'message_daily_limit', '4th message on same India day refused for creator');
select pg_temp.act_as('08');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e1'), 'Fourth try', 'Too many'),
  '22023', 'message_daily_limit', 'limit is per event, not per sender');

select pg_temp.act_as('09');
select is((public.send_event_message(pg_temp.id('e8'), 'New day update', 'Club session starts at 4.')).recipient_count, 1,
  '3 messages from yesterday IST do not block sending today IST');

select pg_temp.act_as('f1');
select throws_ok(
  format('insert into public.event_messages (event_id, sender_id, title, body, recipient_count) values (%L, %L, %L, %L, 1)',
         pg_temp.id('e1'), pg_temp.id('f1'), 'Bypass', 'Nope'),
  '42501', null, 'direct insert into event_messages is refused');
select throws_ok(
  format('update public.event_messages set title = %L where event_id = %L', 'Edited', pg_temp.id('e1')),
  '42501', null, 'direct update on event_messages is refused');

-- ---------------------------------------------------------------------------
-- 4. Reading history (RLS and event_messages_list) (20 tests)
-- ---------------------------------------------------------------------------
select throws_ok(
  format('delete from public.event_messages where event_id = %L', pg_temp.id('e1')),
  '42501', null, 'direct delete on event_messages is refused');

select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(format('select * from public.event_messages_list(%L)', pg_temp.id('e1')),
  '28000', 'not_authenticated', 'request with no user refused event_messages_list');

select pg_temp.act_as('01');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 0,
  'registered student sees 0 rows in direct table select');
select throws_ok(format('select * from public.event_messages_list(%L)', pg_temp.id('e1')),
  '42501', 'not_event_organizer', 'registered student refused event_messages_list');
select pg_temp.act_as('06');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 0,
  'coordinator sees 0 rows');
select pg_temp.act_as('07');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 0,
  'volunteer sees 0 rows');
select pg_temp.act_as('f2');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 0,
  'uninvolved faculty sees 0 rows');
select pg_temp.act_as('c3');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 0,
  'other institute admin sees 0 rows');
select pg_temp.act_as('c4');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 0,
  'other department admin sees 0 rows');
select pg_temp.act_as('c2');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e8')), 0,
  'institute admin cannot read university-department club messages');

select pg_temp.act_as('f1');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 3,
  'creator reads all 3 rows on e1');
select pg_temp.act_as('08');
select is(
  (select count(*)::int from public.event_messages_list(pg_temp.id('e1')) where is_me and sender_name = 'Person 08'),
  1,
  'assigned organiser sees history with sender_name and is_me');
select pg_temp.act_as('c1');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 3,
  'department admin reads event messages in own department');
select pg_temp.act_as('c2');
select is((select count(*)::int from public.event_messages_list(pg_temp.id('e1'))), 3,
  'institute admin reads event messages in own institute');
select pg_temp.act_as('a1');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 3,
  'university admin reads event messages');
select pg_temp.act_as('50');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 3,
  'super admin reads event messages');
select pg_temp.act_as('c5');
select is((select count(*)::int from public.event_messages_list(pg_temp.id('e8'))), 4,
  'Hub department admin reads all 4 club event messages');

-- Revoked scope admin loses read access.
reset role;
delete from public.admin_scopes where user_id = pg_temp.id('c1');
set local role authenticated;
select pg_temp.act_as('c1');
select is((select count(*)::int from public.event_messages where event_id = pg_temp.id('e1')), 0,
  'revoked department admin sees 0 rows');
select throws_ok(format('select * from public.event_messages_list(%L)', pg_temp.id('e1')),
  '42501', 'not_event_organizer', 'revoked department admin refused event_messages_list');

-- Removed club team member loses send and read access.
reset role;
delete from public.club_members where club_id = pg_temp.id('cb') and user_id = pg_temp.id('10');
set local role authenticated;
select pg_temp.act_as('10');
select throws_ok(format('select public.send_event_message(%L, %L, %L)', pg_temp.id('e8'), 'After removal', 'Nope'),
  '42501', 'not_event_organizer', 'removed club team member cannot send');

-- Deleting sender keeps message history with null sender_name.
select pg_temp.act_as('11');
select is((public.send_event_message(pg_temp.id('e9'), 'Welcome', 'See you soon.')).recipient_count, 1,
  'disposable organiser sends message on e9');
reset role;
delete from auth.users where id = pg_temp.id('11');
set local role authenticated;
select pg_temp.act_as('f1');
select is(
  (select concat_ws('|', title, coalesce(sender_name, 'GONE'), is_me::text)
   from public.event_messages_list(pg_temp.id('e9')) limit 1),
  'Welcome|GONE|false',
  'deleting sender account keeps event message with null sender_name');

select * from finish();
rollback;
