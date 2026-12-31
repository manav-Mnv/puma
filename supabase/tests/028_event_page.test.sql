-- T63: speakers, agenda, FAQ, contact and "who is running this", and who is refused.
begin;
create extension if not exists pgtap with schema extensions;
select plan(106);

-- 01 registered student, 02 coordinator, 03 volunteer, 04 unregistered student, 05 waiting student,
-- 06 named organiser, c1 Alpha admin (approver), c2 Gamma admin (another area), f1 faculty creator,
-- 50 super admin.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || k)::uuid, 't63p' || k || '@paruluniversity.ac.in', now(),
       jsonb_build_object('name', 'Person ' || k)
from unnest(array['01','02','03','04','05','06','c1','c2','f1','50']) k;
insert into public.departments (institute_id, name) values (1, 'T63 Alpha'), (2, 'T63 Gamma');

update public.profiles
set student_id = '25UG6300' || right(id::text, 2), institute_id = 1, course = 'B.Tech', year = 1, semester = 1,
    phone = '90000000' || right(id::text, 2), personal_email = 't63x' || right(id::text, 2) || '@gmail.com',
    residence = 'hosteller', consent_at = now(), onboarded_at = now()
where right(id::text, 2) ~ '^0[1-6]$';
update public.profiles
set role = 'faculty', is_staff = true, staff_mis_id = 'EMP63' || upper(right(id::text, 2)), designation = 'Prof', institute_id = 1,
    phone = '9876543210', personal_email = 't63x' || right(id::text, 2) || '@gmail.com', consent_at = now(), onboarded_at = now()
where right(id::text, 2) in ('c1', 'c2', 'f1');
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-000000000050';

create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || k, 'role', 'authenticated')::text, true);
$$;
-- People, events and rows share one id pattern.
create function pg_temp.id(k text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || k)::uuid $$;
create function pg_temp.dept(n text) returns smallint language sql security definer as $$ select id from public.departments where name = n $$;
create function pg_temp.logged(k text, part text) returns int language sql security definer as $$
  select count(*)::int from public.change_log
  where action = 'event_edited' and target_id = pg_temp.id(k) and details ? part;
$$;
-- How many speakers, agenda items, questions and contacts the caller can read.
create function pg_temp.sees(k text) returns text language sql as $$
  select concat_ws(',',
    (select count(*) from public.event_speakers where event_id = pg_temp.id(k)),
    (select count(*) from public.event_agenda where event_id = pg_temp.id(k)),
    (select count(*) from public.event_faqs where event_id = pg_temp.id(k)),
    (select count(name) from public.event_contacts where event_id = pg_temp.id(k)));
$$;
create function pg_temp.team(k text) returns int language sql as $$
  select count(*)::int from public.event_public_team(pg_temp.id(k));
$$;
create function pg_temp.phones(k text) returns text language sql as $$
  select coalesce(string_agg(phone, ',' order by phone), '') from public.event_public_team(pg_temp.id(k));
$$;
-- Tries all four page changes and says what each answered.
create function pg_temp.try_all(k text) returns text language plpgsql as $$
declare
  v_sql text;
  v_out text[] := '{}';
begin
  foreach v_sql in array array[
    format('select public.set_event_speakers(%L, %L)', pg_temp.id(k), '[]'),
    format('select public.set_event_agenda(%L, %L)', pg_temp.id(k), '[]'),
    format('select public.set_event_faqs(%L, %L)', pg_temp.id(k), '[]'),
    format('select public.set_event_contact(%L, %L)', pg_temp.id(k), '{"name":"Try","phone":"9876500009"}')
  ] loop
    begin
      execute v_sql;
      v_out := v_out || 'ok'::text;
    exception when others then
      v_out := v_out || sqlerrm;
    end;
  end loop;
  return array_to_string(v_out, ',');
end;
$$;
create function pg_temp.days(n int) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('starts_at', now() + d * interval '1 day',
    'ends_at', now() + d * interval '1 day' + interval '2 hours') order by d)
  from generate_series(1, n) d;
$$;

insert into public.events (id, title, venue, starts_at, ends_at, department_id, creator_id, creator_role, status, is_verified)
select pg_temp.id(e), 'T63 ' || e, 'Lab 1', now() + interval '1 day', now() + interval '1 day 2 hours',
       pg_temp.dept(d), pg_temp.id(c), 'faculty', s::public.event_status, s in ('published', 'completed')
from (values ('e1', 'T63 Alpha', 'f1', 'published'), ('e2', 'T63 Alpha', 'f1', 'draft'),
             ('e4', 'T63 Gamma', 'c2', 'published'), ('e5', 'T63 Alpha', 'f1', 'completed')) v(e, d, c, s);
insert into public.event_helpers (event_id, user_id, added_by, role) values
  (pg_temp.id('e1'), pg_temp.id('02'), pg_temp.id('f1'), 'coordinator'),
  (pg_temp.id('e1'), pg_temp.id('03'), pg_temp.id('f1'), 'volunteer'),
  (pg_temp.id('e1'), pg_temp.id('06'), pg_temp.id('f1'), 'event_admin'),
  (pg_temp.id('e2'), pg_temp.id('03'), pg_temp.id('f1'), 'volunteer'),
  (pg_temp.id('e5'), pg_temp.id('02'), pg_temp.id('f1'), 'coordinator');
insert into public.registrations (event_id, user_id) values (pg_temp.id('e1'), pg_temp.id('01')), (pg_temp.id('e5'), pg_temp.id('01'));
insert into public.registrations (event_id, user_id, status, waiting_since, waiting_seq)
values (pg_temp.id('e1'), pg_temp.id('05'), 'waiting', now(), 1);
insert into public.event_contacts (event_id, name, phone) values (pg_temp.id('e5'), 'Old Contact', '9876500005');

-- ---------------------------------------------------------------------------
-- Tables and grants
-- ---------------------------------------------------------------------------
select is((select count(*)::int from pg_class
           where oid in ('public.event_speakers'::regclass, 'public.event_agenda'::regclass,
                         'public.event_faqs'::regclass, 'public.event_contacts'::regclass)
             and relrowsecurity), 4, 'RLS is on for every new table');
select is(has_column_privilege('anon', 'public.event_contacts', 'phone', 'select'), false, 'Anon cannot select the contact phone');
select is(has_column_privilege('authenticated', 'public.event_contacts', 'phone', 'select'), false, 'Nor can signed-in people');
select is((select bool_or(has_function_privilege('anon', p.oid, 'execute')) from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('set_event_speakers', 'set_event_agenda', 'set_event_faqs',
             'set_event_contact', 'set_my_event_visibility', 'event_contact_phone', 'event_for_page_edit')), false,
  'Signed-out users can call no change and no contact phone');
select is(has_function_privilege('authenticated', 'public.event_for_page_edit(uuid, boolean)', 'execute'), false,
  'The inner check cannot be called');

set local role authenticated;
select pg_temp.act_as('50');
select public.grant_admin(pg_temp.id('c1'), null, pg_temp.dept('T63 Alpha'));
select public.grant_admin(pg_temp.id('c2'), null, pg_temp.dept('T63 Gamma'));

-- ---------------------------------------------------------------------------
-- Speakers: add, change, remove
-- ---------------------------------------------------------------------------
select pg_temp.act_as('f1');
select lives_ok($$ select public.set_event_speakers(pg_temp.id('e1'), jsonb_build_array(
  jsonb_build_object('id', pg_temp.id('a1'), 'name', ' Asha Rao ', 'designation', 'Professor', 'topic', 'Robots'),
  jsonb_build_object('id', pg_temp.id('a2'), 'name', 'Ben Shah', 'designation', ' '))) $$, 'The creator adds speakers');
select results_eq(
  $$ select name, designation, position::int from public.event_speakers where event_id = pg_temp.id('e1') order by position $$,
  $$ values ('Asha Rao', 'Professor', 1), ('Ben Shah', null::text, 2) $$,
  'Saved trimmed, in order, blank as empty');
select is(pg_temp.logged('e1', 'speakers'), 1, 'The change is logged');
select public.set_event_speakers(pg_temp.id('e1'), jsonb_build_array(
  jsonb_build_object('id', pg_temp.id('a1'), 'name', 'Asha Rao', 'designation', 'Professor', 'topic', 'Robots'),
  jsonb_build_object('id', pg_temp.id('a2'), 'name', 'Ben Shah')));
select is(pg_temp.logged('e1', 'speakers'), 1, 'An unchanged save logs nothing');
select public.set_event_speakers(pg_temp.id('e1'), jsonb_build_array(
  jsonb_build_object('id', pg_temp.id('a2'), 'name', 'Ben S. Shah'),
  jsonb_build_object('name', 'Chitra Iyer')));
select results_eq(
  $$ select name from public.event_speakers where event_id = pg_temp.id('e1') order by position $$,
  $$ values ('Ben S. Shah'), ('Chitra Iyer') $$,
  'One changed, one added, one removed');
select is((select id from public.event_speakers where name = 'Ben S. Shah'), pg_temp.id('a2'), 'A changed speaker keeps the id');

select throws_ok($$ select public.set_event_speakers(pg_temp.id('e1'), '{}') $$, '22023', 'invalid_speakers', 'Not a list');
select throws_ok($$ select public.set_event_speakers(pg_temp.id('e1'), '[{}]') $$, '22023', 'invalid_speakers', 'No name');
select throws_ok($$ select public.set_event_speakers(pg_temp.id('e1'), '[{"name":"A"}]') $$, '22023', 'invalid_speakers', 'A one-letter name');
select throws_ok($$ select public.set_event_speakers(pg_temp.id('e1'), '[{"id":"nope","name":"Dev"}]') $$, '22023', 'invalid_speakers', 'A bad id');
select throws_ok($$ select public.set_event_speakers(pg_temp.id('e1'), jsonb_build_array(
  jsonb_build_object('id', pg_temp.id('a2'), 'name', 'Dev'), jsonb_build_object('id', pg_temp.id('a2'), 'name', 'Esha'))) $$,
  '22023', 'invalid_speakers', 'The same id twice');
select throws_ok($$ select public.set_event_speakers(pg_temp.id('e1'),
  (select jsonb_agg(jsonb_build_object('name', 'Speaker ' || n)) from generate_series(1, 21) n)) $$,
  '22023', 'invalid_speakers', 'More than 20');
select pg_temp.act_as('c2');
select throws_ok($$ select public.set_event_speakers(pg_temp.id('e4'),
  jsonb_build_array(jsonb_build_object('id', pg_temp.id('a2'), 'name', 'Taken'))) $$,
  '22023', 'invalid_speakers', 'Another event cannot take a speaker over');
select pg_temp.act_as('f1');
select results_eq(
  $$ select name from public.event_speakers where event_id = pg_temp.id('e1') order by position $$,
  $$ values ('Ben S. Shah'), ('Chitra Iyer') $$,
  'Refused saves change nothing');
select public.set_event_speakers(pg_temp.id('e1'), '[]');
select is((select count(*)::int from public.event_speakers where event_id = pg_temp.id('e1')), 0, 'An empty list removes all');
select public.set_event_speakers(pg_temp.id('e1'), '[{"name":"Chitra Iyer"}]');

-- ---------------------------------------------------------------------------
-- Agenda
-- ---------------------------------------------------------------------------
select public.set_event_days(pg_temp.id('e1'), pg_temp.days(2));
select results_eq(
  $$ select title from public.set_event_agenda(pg_temp.id('e1'), jsonb_build_array(
       jsonb_build_object('id', pg_temp.id('b1'), 'day_no', 2, 'start_time', '09:00', 'title', 'Closing'),
       jsonb_build_object('id', pg_temp.id('b2'), 'day_no', 1, 'start_time', '11:00', 'end_time', '12:00', 'title', 'Talk', 'room', 'R1'),
       jsonb_build_object('id', pg_temp.id('b3'), 'day_no', 1, 'start_time', '10:00', 'title', 'Opening'))) $$,
  $$ values ('Opening'), ('Talk'), ('Closing') $$,
  'Agenda items come back by day and time');
select is(pg_temp.logged('e1', 'agenda'), 1, 'The agenda change is logged');
select throws_ok($$ select public.set_event_agenda(pg_temp.id('e1'), '[{"day_no":3,"start_time":"10:00","title":"Talk"}]') $$,
  '22023', 'invalid_agenda', 'A day the event does not have');
select throws_ok($$ select public.set_event_agenda(pg_temp.id('e1'), '[{"day_no":1,"start_time":"10:00","end_time":"09:00","title":"Talk"}]') $$,
  '22023', 'invalid_agenda', 'Ends before it starts');
select throws_ok($$ select public.set_event_agenda(pg_temp.id('e1'), '[{"day_no":1,"start_time":"25:00","title":"Talk"}]') $$,
  '22023', 'invalid_agenda', 'No such time');
select throws_ok($$ select public.set_event_agenda(pg_temp.id('e1'), '[{"day_no":1,"title":"Talk"}]') $$,
  '22023', 'invalid_agenda', 'No start time');
select throws_ok($$ select public.set_event_agenda(pg_temp.id('e1'), '[{"day_no":1,"start_time":"10:00"}]') $$,
  '22023', 'invalid_agenda', 'No title');
select public.set_event_days(pg_temp.id('e1'), pg_temp.days(1));
select results_eq(
  $$ select title from public.event_agenda where event_id = pg_temp.id('e1') order by start_time $$,
  $$ values ('Opening'), ('Talk') $$,
  'A removed day takes its items with it');

-- ---------------------------------------------------------------------------
-- FAQ
-- ---------------------------------------------------------------------------
select public.set_event_faqs(pg_temp.id('e1'), jsonb_build_array(
  jsonb_build_object('id', pg_temp.id('d1'), 'question', 'Is there a fee?', 'answer', 'No.'),
  jsonb_build_object('id', pg_temp.id('d2'), 'question', 'Is food served?', 'answer', 'No.')));
select is((select count(*)::int from public.event_faqs where event_id = pg_temp.id('e1')), 2, 'Two questions added');
select public.set_event_faqs(pg_temp.id('e1'), jsonb_build_array(
  jsonb_build_object('id', pg_temp.id('d2'), 'question', 'Is food served?', 'answer', 'Yes.')));
select results_eq(
  $$ select question, answer from public.event_faqs where event_id = pg_temp.id('e1') $$,
  $$ values ('Is food served?', 'Yes.') $$,
  'One changed, one removed');
select is(pg_temp.logged('e1', 'faqs'), 2, 'Both changes are logged');
select throws_ok($$ select public.set_event_faqs(pg_temp.id('e1'), '[{"question":"Why?"}]') $$, '22023', 'invalid_faqs', 'No answer');
select throws_ok($$ select public.set_event_faqs(pg_temp.id('e1'), '[{"question":" ","answer":"Yes"}]') $$, '22023', 'invalid_faqs', 'No question');

select pg_temp.act_as('c2');
select throws_ok($$ select public.set_event_agenda(pg_temp.id('e4'), jsonb_build_array(
  jsonb_build_object('id', pg_temp.id('b2'), 'day_no', 1, 'start_time', '10:00', 'title', 'Taken'))) $$,
  '22023', 'invalid_agenda', 'Another event cannot take an agenda item over');
select throws_ok($$ select public.set_event_faqs(pg_temp.id('e4'), jsonb_build_array(
  jsonb_build_object('id', pg_temp.id('d2'), 'question', 'Taken?', 'answer', 'Yes.'))) $$,
  '22023', 'invalid_faqs', 'Nor a question');
select pg_temp.act_as('f1');

-- ---------------------------------------------------------------------------
-- Contact
-- ---------------------------------------------------------------------------
select public.set_event_contact(pg_temp.id('e1'),
  '{"name":" Dev Patel ","email":"Dev@Example.com","phone":"+91 98765 00001"}');
select results_eq(
  $$ select name, email from public.event_contacts where event_id = pg_temp.id('e1') $$,
  $$ values ('Dev Patel', 'dev@example.com') $$,
  'The contact is saved');
select is(public.event_contact_phone(pg_temp.id('e1')), '9876500001', 'The organiser reads the number, without +91');
select public.set_event_contact(pg_temp.id('e1'),
  '{"name":"Dev Patel","email":"dev@example.com","phone":"9876500001"}');
select is(pg_temp.logged('e1', 'contact'), 1, 'An unchanged contact logs nothing');
select throws_ok($$ select public.set_event_contact(pg_temp.id('e1'), '{"name":"Dev"}') $$, '22023', 'invalid_contact', 'No email and no phone');
select throws_ok($$ select public.set_event_contact(pg_temp.id('e1'), '{"email":"a@b.co"}') $$, '22023', 'invalid_contact', 'No name');
select throws_ok($$ select public.set_event_contact(pg_temp.id('e1'), '{"name":"Dev","email":"dev"}') $$, '22023', 'invalid_contact', 'Not an email');
select throws_ok($$ select public.set_event_contact(pg_temp.id('e1'), '{"name":"Dev","email":"a@b.co","phone":"abc"}') $$,
  '22023', 'invalid_contact', 'Not a number');
select throws_ok($$ select public.set_event_contact(pg_temp.id('e1'), '[]') $$, '22023', 'invalid_contact', 'Not an object');
select public.set_event_contact(pg_temp.id('e1'), null);
select is((select count(name)::int from public.event_contacts where event_id = pg_temp.id('e1')), 0, 'Null removes the contact');
select public.set_event_contact(pg_temp.id('e1'), '{"name":"Dev Patel","phone":"9876500001"}');
select public.set_event_contact(pg_temp.id('e1'), '{}');
select is((select count(name)::int from public.event_contacts where event_id = pg_temp.id('e1')), 0, 'An empty object removes it too');
select public.set_event_contact(pg_temp.id('e1'), '{"name":"Dev Patel","email":"dev@example.com","phone":"9876500001"}');

-- ---------------------------------------------------------------------------
-- Who is refused
-- ---------------------------------------------------------------------------
select pg_temp.act_as('04');
select is(pg_temp.try_all('e1'), 'not_event_organizer,not_event_organizer,not_event_organizer,not_event_organizer',
  'An unregistered student changes nothing');
select pg_temp.act_as('01');
select is(pg_temp.try_all('e1'), 'not_event_organizer,not_event_organizer,not_event_organizer,not_event_organizer',
  'Nor a registered one');
select pg_temp.act_as('02');
select is(pg_temp.try_all('e1'), 'not_event_organizer,not_event_organizer,not_event_organizer,not_event_organizer',
  'Nor a coordinator');
select pg_temp.act_as('03');
select is(pg_temp.try_all('e1'), 'not_event_organizer,not_event_organizer,not_event_organizer,not_event_organizer',
  'Nor a volunteer');
select pg_temp.act_as('c2');
select is(pg_temp.try_all('e1'), 'not_event_organizer,not_event_organizer,not_event_organizer,not_event_organizer',
  'Nor the admin of another area');
select pg_temp.act_as('c1');
select is(pg_temp.try_all('e1'), 'not_event_organizer,not_event_organizer,not_event_organizer,not_event_organizer',
  'Nor the area admin, who does not run it');
select pg_temp.act_as('f1');
select is(pg_temp.try_all('e5'), 'event_not_editable,event_not_editable,event_not_editable,event_not_editable',
  'A completed event cannot be changed');
select throws_ok($$ insert into public.event_speakers (event_id, position, name) values (pg_temp.id('e1'), 9, 'Direct') $$,
  '42501', null, 'No direct insert');
select throws_ok($$ update public.event_faqs set answer = 'x' $$, '42501', null, 'No direct update');
select throws_ok($$ delete from public.event_agenda $$, '42501', null, 'No direct delete');
select throws_ok($$ delete from public.event_contacts $$, '42501', null, 'Nor of the contact');
select throws_ok($$ update public.event_helpers set show_me = true, show_phone = true $$, '42501', null,
  'An organiser cannot say yes for someone else');
select throws_ok($$ select phone from public.event_contacts $$, '42501', null, 'The phone column is closed even to the organiser');

select pg_temp.act_as('06');
select lives_ok($$ select public.set_event_faqs(pg_temp.id('e1'), jsonb_build_array(
  jsonb_build_object('id', pg_temp.id('d2'), 'question', 'Is food served?', 'answer', 'Yes, lunch.'))) $$,
  'The named organiser can change the page');

select pg_temp.act_as('01');
select is(public.event_contact_phone(pg_temp.id('e1')), '9876500001', 'A registered student reads the contact phone');
select pg_temp.act_as('05');
select is(public.event_contact_phone(pg_temp.id('e1')), null, 'A waiting student does not');
select pg_temp.act_as('04');
select is(public.event_contact_phone(pg_temp.id('e1')), null, 'Nor an unregistered one');
select pg_temp.act_as('c2');
select is(public.event_contact_phone(pg_temp.id('e1')), null, 'Nor the admin of another area');

-- ---------------------------------------------------------------------------
-- Who is running this: nobody until they say yes
-- ---------------------------------------------------------------------------
select pg_temp.act_as('01');
select is(pg_temp.team('e1'), 0, 'Nobody is listed without saying yes');
select throws_ok($$ select public.set_my_event_visibility(pg_temp.id('e1'), true, false) $$, '42501', 'not_event_team',
  'A student not on the team cannot list themselves');
select pg_temp.act_as('02');
select throws_ok($$ select public.set_my_event_visibility(pg_temp.id('e1'), false, true) $$, '22023', 'invalid_visibility',
  'No phone without a name');
select throws_ok($$ select public.set_my_event_visibility(pg_temp.id('e1'), true, null) $$, '22023', 'invalid_visibility',
  'Both answers are needed');
select public.set_my_event_visibility(pg_temp.id('e1'), true, false);
select pg_temp.act_as('03');
select public.set_my_event_visibility(pg_temp.id('e1'), true, true);
select is((select show_me or show_phone from public.event_helpers
           where event_id = pg_temp.id('e2') and user_id = pg_temp.id('03')), false,
  'A yes on one event does not reach another');
select pg_temp.act_as('01');
select results_eq(
  $$ select full_name, role::text, is_team_lead, phone, is_me from public.event_public_team(pg_temp.id('e1')) $$,
  $$ values ('Person 02', 'coordinator', false, null::text, false),
            ('Person 03', 'volunteer', false, '9000000003', false) $$,
  'A registered student sees the number only of the person who shared it');
select pg_temp.act_as('04');
select is(pg_temp.team('e1') || '|' || pg_temp.phones('e1'), '2|', 'An unregistered student sees names, no number');
select pg_temp.act_as('05');
select is(pg_temp.phones('e1'), '', 'A waiting student sees no number');
select pg_temp.act_as('f1');
select is(pg_temp.phones('e1'), '', 'An organiser who is not registered sees none');
select pg_temp.act_as('c2');
select is(pg_temp.phones('e1'), '', 'Nor the admin of another area');
select pg_temp.act_as('02');
select results_eq(
  $$ select full_name, phone, is_me from public.event_public_team(pg_temp.id('e1')) $$,
  $$ values ('Person 02', null::text, true), ('Person 03', null::text, false) $$,
  'A coordinator who is not registered sees no number either');
select is((select count(*)::int from public.event_helpers where event_id = pg_temp.id('e1') and user_id <> pg_temp.id('02')), 0,
  'A helper reads no other team row');

select pg_temp.act_as('01');
select is((select count(*)::int from public.event_helpers where event_id = pg_temp.id('e1')), 0, 'A student reads no team row');
select is((select count(*)::int from public.profiles where id = pg_temp.id('03')), 0, 'Nor the profile with the number');
select throws_ok($$ select * from public.event_team(pg_temp.id('e1')) $$, '42501', null, 'The full team list stays with the organisers');
select is((select count(*)::int from information_schema.columns
           where table_schema = 'public' and table_name = 'event_feed' and column_name like '%phone%'), 0,
  'The event feed has no phone');

-- Taken back.
select pg_temp.act_as('03');
select public.set_my_event_visibility(pg_temp.id('e1'), true, false);
select pg_temp.act_as('01');
select is(pg_temp.team('e1') || '|' || pg_temp.phones('e1'), '2|', 'A number taken back is gone, the name stays');
select pg_temp.act_as('03');
select public.set_my_event_visibility(pg_temp.id('e1'), false, false);
select pg_temp.act_as('01');
select is(pg_temp.team('e1'), 1, 'A name taken back is gone');

reset role;
select is((select count(*)::int from public.change_log where target_id = pg_temp.id('e1') and action = 'helper_role_changed'), 0,
  'Saying yes or no is not logged as a role change');
set local role authenticated;
select pg_temp.act_as('03');
select public.set_my_event_visibility(pg_temp.id('e1'), true, true);
reset role;
delete from public.event_helpers where event_id = pg_temp.id('e1') and user_id = pg_temp.id('03');
insert into public.event_helpers (event_id, user_id, added_by, role)
values (pg_temp.id('e1'), pg_temp.id('03'), pg_temp.id('f1'), 'volunteer');
set local role authenticated;
select pg_temp.act_as('01');
select is(pg_temp.phones('e1'), '', 'Someone removed and added again starts with no yes');
select pg_temp.act_as('03');
select public.set_my_event_visibility(pg_temp.id('e1'), true, true);
reset role;
delete from public.registrations where event_id = pg_temp.id('e1') and user_id = pg_temp.id('01');
set local role authenticated;
select pg_temp.act_as('01');
select is(pg_temp.phones('e1'), '', 'A cancelled registration sees no number');
select is(public.event_contact_phone(pg_temp.id('e1')), null, 'And no contact phone');

select pg_temp.act_as('06');
select public.set_my_event_visibility(pg_temp.id('e1'), true, false);
select results_eq(
  $$ select full_name from public.event_public_team(pg_temp.id('e1')) $$,
  $$ values ('Person 06'), ('Person 02'), ('Person 03') $$,
  'Organisers first, then coordinators, then volunteers');
select pg_temp.act_as('02');
select public.set_my_event_visibility(pg_temp.id('e5'), true, true);
select pg_temp.act_as('01');
select is(pg_temp.team('e5') || '|' || pg_temp.phones('e5'), '1|', 'After the event a shared number is no longer shown');
select pg_temp.act_as('02');
select lives_ok($$ select public.set_my_event_visibility(pg_temp.id('e5'), false, false) $$,
  'A yes can be taken back after the event too');
select pg_temp.act_as('01');
select is(public.event_contact_phone(pg_temp.id('e5')), null, 'After the event the contact phone is no longer given out');
select pg_temp.act_as('f1');
select is(public.event_contact_phone(pg_temp.id('e5')), '9876500005', 'The organiser still reads it');
select lives_ok($$ select public.set_event_contact(pg_temp.id('e5'), null) $$, 'and can remove it after the event');
select is((select count(name)::int from public.event_contacts where event_id = pg_temp.id('e5')), 0, 'It is gone');

-- ---------------------------------------------------------------------------
-- A draft stays with its team; the approver reads it once it is submitted
-- ---------------------------------------------------------------------------
select pg_temp.act_as('f1');
select public.set_event_speakers(pg_temp.id('e2'), '[{"name":"Draft Speaker"}]');
select public.set_event_agenda(pg_temp.id('e2'), '[{"day_no":1,"start_time":"10:00","title":"Talk"}]');
select public.set_event_faqs(pg_temp.id('e2'), '[{"question":"Why?","answer":"Because."}]');
select public.set_event_contact(pg_temp.id('e2'), '{"name":"Dev","phone":"9876500002"}');
select pg_temp.act_as('03');
select public.set_my_event_visibility(pg_temp.id('e2'), true, true);
select pg_temp.act_as('f1');
select is(pg_temp.sees('e2') || '|' || pg_temp.team('e2'), '1,1,1,1|1', 'The creator reads the draft page');
select pg_temp.act_as('03');
select is(pg_temp.sees('e2'), '1,1,1,1', 'A volunteer on the team reads it too, as they read the draft event');
select pg_temp.act_as('04');
select is(pg_temp.sees('e2') || '|' || pg_temp.team('e2'), '0,0,0,0|0', 'A student does not');
select pg_temp.act_as('c1');
select is(pg_temp.sees('e2') || '|' || pg_temp.team('e2'), '0,0,0,0|0', 'Nor the approver, before it is sent');
reset role;
update public.events set status = 'pending' where id = pg_temp.id('e2');
set local role authenticated;
select pg_temp.act_as('c1');
select is(pg_temp.sees('e2') || '|' || pg_temp.team('e2'), '1,1,1,1|1', 'The approver reads it once it is waiting');
select is(public.event_contact_phone(pg_temp.id('e2')), null, 'But not the contact phone');
select pg_temp.act_as('c2');
select is(pg_temp.sees('e2') || '|' || pg_temp.team('e2'), '0,0,0,0|0', 'The admin of another area reads nothing');

-- ---------------------------------------------------------------------------
-- Signed out
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is(pg_temp.sees('e1'), '1,2,1,1', 'A signed-out visitor reads a published page');
select is(pg_temp.sees('e2') || '|' || pg_temp.team('e2'), '0,0,0,0|0', 'But not an unpublished one');
select is(pg_temp.team('e1') || '|' || pg_temp.phones('e1'), '3|', 'Sees the names people shared and no number');
select throws_ok($$ select phone from public.event_contacts $$, '42501', null, 'Cannot select the contact phone');
select throws_ok($$ select public.event_contact_phone(pg_temp.id('e1')) $$, '42501', null, 'Cannot call for it');
select throws_ok($$ select public.set_my_event_visibility(pg_temp.id('e1'), true, true) $$, '42501', null, 'Cannot say yes');
select throws_ok($$ select public.set_event_faqs(pg_temp.id('e1'), '[]') $$, '42501', null, 'Cannot change the page');

select * from finish();
rollback;
