-- STAGING ONLY. Run after staging/seed.sql and then migrations 20270104..20270107:
--   psql -v ON_ERROR_STOP=1 -f staging/checks.sql
-- Everything happens in one transaction that ends in ROLLBACK, so it can be run again.
-- Prints every FAIL row and a total, then exits non-zero if anything failed.

begin;

do $$
begin
  if to_regclass('public.admin_scopes') is null or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'events' and column_name = 'approved_by_review'
  ) then
    raise exception 'apply migrations 20270104000001 to 20270107000001 first';
  end if;
  if (select count(*) from public.profiles where id::text like '5eed0000-%') <> 27 then
    raise exception 'staging/seed.sql is not applied (or was changed)';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create temp table results (n serial, name text not null, ok boolean not null, detail text);

create function pg_temp.rec(p_name text, p_ok boolean, p_detail text default '') returns void
language sql security definer as $$
  insert into results (name, ok, detail) values (p_name, coalesce(p_ok, false), p_detail);
$$;

create function pg_temp.pid(n text) returns uuid language sql as $$ select ('5eed0000-0000-0000-0000-0000000000' || n)::uuid $$;
create function pg_temp.eid(n text) returns uuid language sql as $$ select ('e5eed000-0000-0000-0000-0000000000' || n)::uuid $$;
create function pg_temp.cid(n text) returns uuid language sql as $$ select ('c5eed000-0000-0000-0000-0000000000' || n)::uuid $$;
create function pg_temp.dept(n text) returns smallint language sql security definer as $$
  select id from public.departments where name = 'Test Department ' || n;
$$;
create function pg_temp.inst() returns smallint language sql security definer as $$
  select institute_id from public.departments where name = 'Test Department A';
$$;
create function pg_temp.event(t text) returns uuid language sql security definer as $$ select id from public.events where title = t $$;
create function pg_temp.q(n int) returns uuid language sql as $$ select ('a5eed000-0000-0000-0000-00000000000' || n)::uuid $$;

-- act('17') signs in as that person, act('anon') as a visitor, act(null) goes back to the owner.
create function pg_temp.act(n text) returns void language plpgsql as $$
begin
  if n is null then
    perform set_config('role', 'none', true);
    perform set_config('request.jwt.claims', '{}', true);
  elsif n = 'anon' then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims',
      json_build_object('sub', pg_temp.pid(n), 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end;
$$;

-- The query (one value) must give the expected text.
create function pg_temp.eq(p_name text, p_sql text, p_expected text) returns void language plpgsql as $$
declare v text;
begin
  execute p_sql into v;
  perform pg_temp.rec(p_name, v is not distinct from p_expected,
    'expected ' || coalesce(p_expected, 'null') || ', got ' || coalesce(v, 'null'));
exception when others then
  perform pg_temp.rec(p_name, false, 'error ' || sqlstate || ': ' || sqlerrm);
end;
$$;

-- The statement must work. Its effect stays until the final rollback.
create function pg_temp.allowed(p_name text, p_sql text) returns void language plpgsql as $$
begin
  execute p_sql;
  perform pg_temp.rec(p_name, true);
exception when others then
  perform pg_temp.rec(p_name, false, 'error ' || sqlstate || ': ' || sqlerrm);
end;
$$;

-- The statement must fail with this message or SQLSTATE. If it works, its effect is undone.
create function pg_temp.refused(p_name text, p_sql text, p_error text default '42501') returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'was_not_refused';
exception when others then
  perform pg_temp.rec(p_name, sqlerrm = p_error or sqlstate = p_error,
    'expected ' || p_error || ', got ' || sqlstate || ': ' || sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- (a) Backfills, read before anything is changed. Only seeded rows are looked at.
-- ---------------------------------------------------------------------------
select pg_temp.eq('days: one per seeded event',
  $q$select count(*) || '/' || count(distinct event_id) from public.event_days where event_id::text like 'e5eed000-%'$q$, '12/12');
select pg_temp.eq('days: day 1 equals the event window',
  $q$select count(*) from public.events e where e.id::text like 'e5eed000-%' and not exists (
       select 1 from public.event_days d where d.event_id = e.id and d.day_no = 1
         and d.starts_at = e.starts_at and d.ends_at = e.ends_at)$q$, '0');
select pg_temp.eq('attendance_days: one row per seeded attendance, same mode, scanner and time',
  $q$select count(*) || '/' || count(*) filter (where d.day_no = 1 and d.event_id = r.event_id and ad.mode = a.mode
       and ad.scanned_by is not distinct from a.scanned_by and ad.checked_in_at = a.checked_in_at)
     from public.attendance a
     join public.registrations r on r.id = a.registration_id
     join public.attendance_days ad on ad.attendance_id = a.id
     join public.event_days d on d.id = ad.event_day_id
     where r.event_id::text like 'e5eed000-%'$q$, '9/9');
select pg_temp.eq('events: new columns have their defaults',
  $q$select count(*) from public.events where id::text like 'e5eed000-%'
       and not (cert_min_days = 1 and helper_limit = 10 and not guests_allowed and not late_registration
                and institute_id is null)$q$, '0');
select pg_temp.eq('clubs: no institute was invented',
  $q$select count(*) from public.clubs where id::text like 'c5eed000-%' and institute_id is not null$q$, '0');
select pg_temp.eq('helpers: all became volunteers, none team lead',
  $q$select count(*) || '/' || count(*) filter (where role = 'volunteer' and not is_team_lead)
     from public.event_helpers where event_id::text like 'e5eed000-%'$q$, '4/4');
select pg_temp.eq('profiles: old roles unchanged',
  $q$select string_agg(right(id::text, 2) || ':' || role, ',' order by id) from public.profiles
     where id::text like '5eed0000-%' and role <> 'student'$q$,
  '01:super_admin,02:admin,03:faculty,04:ad,05:ad,06:ad,07:faculty,11:club_lead,12:club_lead,14:club_lead,15:club_lead');
select pg_temp.eq('admin_scopes: one department scope per old approver, nobody else',
  $q$select string_agg(right(s.user_id::text, 2) || ':' || coalesce(d.name, 'institute'), ',' order by s.user_id)
     from public.admin_scopes s left join public.departments d on d.id = s.department_id
     where s.user_id::text like '5eed0000-%'$q$,
  '04:Test Department A,05:Test Department B,06:Test Department C');
select pg_temp.eq('role_before_admin: faculty kept (logged, and staff with no record)',
  $q$select string_agg(right(id::text, 2) || ':' || role_before_admin, ',' order by id) from public.profiles
     where id::text like '5eed0000-%' and role_before_admin is not null$q$, '04:faculty,06:faculty');
select pg_temp.eq('batch: every student with an ID, from the ID',
  $q$select count(*) || '/' || count(*) filter (where batch = 2000 + left(student_id, 2)::int)
     from public.profiles where id::text like '5eed0000-%' and student_id is not null and not is_staff$q$, '18/18');
select pg_temp.eq('batch: long numeric ID and FAKE ID',
  $q$select string_agg(batch::text, ',' order by id) from public.profiles
     where id in (pg_temp.pid('11'), pg_temp.pid('26'))$q$, '2025,2024');
select pg_temp.eq('batch: none for staff or people without an ID',
  $q$select count(*) from public.profiles where id::text like '5eed0000-%'
     and (is_staff or student_id is null) and batch is not null$q$, '0');
select pg_temp.eq('profiles: new sign-up columns empty, nobody a guest',
  $q$select count(*) from public.profiles where id::text like '5eed0000-%'
     and (gender is not null or home_department_id is not null or programme_years is not null or is_guest
          or guest_college is not null)$q$, '0');
select pg_temp.eq('approved_by_review: published and completed only',
  $q$select count(*) from public.events where id::text like 'e5eed000-%'
     and approved_by_review is distinct from (status in ('published', 'completed'))$q$, '0');
select pg_temp.eq('points: backfilled from completed events (not manual, staff or live ones)',
  $q$select string_agg(right(event_id::text, 2) || '-' || right(user_id::text, 2) || ':' || reason || ':' || points || ':' || days,
       ',' order by event_id, user_id) from public.point_awards where event_id::text like 'e5eed000-%'$q$,
  '03-17:attended:10:1,03-18:attended:10:1,03-21:volunteer:15:1,03-31:attended:10:1,04-17:attended:10:1,04-22:attended:10:1');
select pg_temp.eq('points: batch and institute filled, no department yet',
  $q$select count(*) from public.point_awards a join public.profiles p on p.id = a.user_id
     where a.event_id::text like 'e5eed000-%'
       and (a.batch is distinct from p.batch or a.batch is null
            or a.institute_id is distinct from p.institute_id or a.department_id is not null)$q$, '0');
select pg_temp.eq('certificates: old ones kept, no decisions made',
  $q$select (select count(*) from public.certificates c join public.attendance a on a.id = c.attendance_id
             join public.registrations r on r.id = a.registration_id where r.event_id::text like 'e5eed000-%')
       || '/' || (select count(*) from public.certificate_decisions)$q$, '8/0');
select pg_temp.eq('registrations: statuses unchanged',
  $q$select string_agg(status || ':' || c, ',' order by status::text) from (
       select status, count(*) c from public.registrations where event_id::text like 'e5eed000-%' group by status) x$q$,
  'cancelled:1,registered:16,waiting:2');

-- ---------------------------------------------------------------------------
-- Fixtures for (b). All of it is rolled back.
-- ---------------------------------------------------------------------------
-- Seed times are relative to the day it ran, so move the events used below.
update public.events set starts_at = now() + interval '5 days', ends_at = now() + interval '5 days 2 hours'
where id in (pg_temp.eid('01'), pg_temp.eid('02'), pg_temp.eid('10'), pg_temp.eid('11'), pg_temp.eid('12'));
update public.events set starts_at = now() + interval '8 days', ends_at = now() + interval '10 days'
where id = pg_temp.eid('05');
update public.events set starts_at = now() - interval '1 hour', ends_at = now() + interval '3 hours'
where id = pg_temp.eid('06');

-- ---------------------------------------------------------------------------
-- Visitor (anon)
-- ---------------------------------------------------------------------------
select pg_temp.act('anon');
select pg_temp.eq('anon: sees published, completed and cancelled events',
  $q$select count(*) from public.event_feed where id::text like 'e5eed000-%'$q$, '7');
select pg_temp.eq('anon: sees no draft, pending or rejected event',
  $q$select count(*) from public.event_feed where id in (pg_temp.eid('02'), pg_temp.eid('07'), pg_temp.eid('08'),
     pg_temp.eid('11'), pg_temp.eid('12'))$q$, '0');
select pg_temp.eq('anon: sees no days of a draft',
  $q$select count(*) from public.event_days where event_id = pg_temp.eid('07')$q$, '0');
select pg_temp.refused('anon: cannot read ' || t, 'select * from public.' || t)
from unnest(array['profiles','registrations','attendance','certificates','event_answers','attendance_days',
                  'point_awards','admin_scopes','certificate_decisions','change_log','event_helpers']) t;
select pg_temp.refused('anon: cannot read the check-in secret', 'select checkin_code from public.events');
select pg_temp.refused('anon: cannot call ' || f, 'select * from public.' || f)
from unnest(array[
  'my_roles()', 'register_for_event(pg_temp.eid(''10''))', 'register_with_answers(pg_temp.eid(''10''))',
  'event_registrations(pg_temp.eid(''01''))', 'export_event_registrations(pg_temp.eid(''01''))',
  'grant_admin(pg_temp.pid(''07''), pg_temp.inst())', 'list_admins()', 'signup_missing_fields()',
  'complete_guest_signup(''{}''::jsonb)', 'set_event_role(pg_temp.eid(''06''), ''x'', ''volunteer'')',
  'event_team(pg_temp.eid(''06''))', 'certificate_list(pg_temp.eid(''04''))']) f;

-- ---------------------------------------------------------------------------
-- Student sign-up and an event with a required question
-- ---------------------------------------------------------------------------
select pg_temp.act('17');
select pg_temp.eq('student: old account is asked for the new fields',
  $q$select array_to_string(public.signup_missing_fields(), ',')$q$, 'department_id,gender,programme_years');
select pg_temp.allowed('student: completes the new sign-up', format($q$select public.complete_signup(%L)$q$,
  jsonb_build_object('full_name', 'Test Student 17', 'student_id', '25FAKE00017', 'institute_id', pg_temp.inst(),
    'department_id', pg_temp.dept('A'), 'gender', 'prefer_not_to_say', 'programme', 'B.Tech CSE',
    'programme_years', 4, 'semester', 3, 'phone', '6000000017', 'residence', 'hosteller', 'consent', true)));
select pg_temp.eq('student: nothing missing after sign-up',
  $q$select cardinality(public.signup_missing_fields())$q$, '0');
select pg_temp.act(null);
select pg_temp.eq('points: old awards get the department once the student picks one',
  $q$select count(*) from public.point_awards where user_id = pg_temp.pid('17') and department_id = pg_temp.dept('A')$q$, '2');

select pg_temp.act('03');
select pg_temp.allowed('organiser: sets a required question', format(
  $q$select public.set_event_questions(pg_temp.eid('01'), %L)$q$,
  jsonb_build_array(jsonb_build_object('id', pg_temp.q(1), 'kind', 'short_text', 'label', 'Why', 'required', true))));
select pg_temp.act('17');
select pg_temp.allowed('student: answers an event already joined',
  $q$select public.answer_event_questions(pg_temp.eid('01'), jsonb_build_object(pg_temp.q(1), 'secret-17'))$q$);
select pg_temp.eq('student: reads own answer', $q$select count(*) from public.event_answers$q$, '1');
select pg_temp.act('22');
select pg_temp.refused('student: cannot register without the required answer',
  $q$select public.register_for_event(pg_temp.eid('01'))$q$, 'answers_required');
select pg_temp.eq('student: joins the waiting list of a full event',
  $q$select status::text from public.register_with_answers(pg_temp.eid('01'),
     jsonb_build_object(pg_temp.q(1), 'secret-22'))$q$, 'waiting');

-- ---------------------------------------------------------------------------
-- Plain student
-- ---------------------------------------------------------------------------
select pg_temp.act('18');
select pg_temp.eq('student: reads only their own profile',
  $q$select count(*) || ':' || min(right(id::text, 2)) from public.profiles$q$, '1:18');
select pg_temp.eq('student: reads only their own registrations',
  $q$select count(*) || '/' || count(*) filter (where user_id = pg_temp.pid('18')) from public.registrations$q$, '3/3');
select pg_temp.eq('student: reads only their own attendance days', $q$select count(*) from public.attendance_days$q$, '2');
select pg_temp.eq('student: reads only their own points',
  $q$select count(*) || '/' || count(*) filter (where user_id = pg_temp.pid('18')) from public.point_awards$q$, '1/1');
select pg_temp.eq('student: reads only their own certificate', $q$select count(*) from public.certificates$q$, '1');
select pg_temp.eq('student: reads nobody else''s answers', $q$select count(*) from public.event_answers$q$, '0');
select pg_temp.eq('student: reads no admin scopes', $q$select count(*) from public.admin_scopes$q$, '0');
select pg_temp.eq('student: cannot see a draft or another pending event',
  $q$select count(*) from public.event_feed where id in (pg_temp.eid('07'), pg_temp.eid('11'))$q$, '0');
select pg_temp.refused('student: cannot write ' || n, s)
from (values
  ('registrations', 'insert into public.registrations (event_id, user_id) values (pg_temp.eid(''10''), pg_temp.pid(''18''))'),
  ('own role', 'update public.profiles set role = ''super_admin'' where id = pg_temp.pid(''18'')'),
  ('events', 'update public.events set status = ''published'' where id = pg_temp.eid(''07'')'),
  ('points', 'update public.point_awards set points = 1000'),
  ('attendance', 'delete from public.attendance'),
  ('admin scopes', 'insert into public.admin_scopes (user_id, institute_id) values (pg_temp.pid(''18''), pg_temp.inst())'),
  ('answers', 'delete from public.event_answers')) v(n, s);
select pg_temp.refused('student: refused ' || f, 'select * from public.' || f, e)
from (values
  ('event_registrations(pg_temp.eid(''01''))', 'not_event_organizer'),
  ('export_event_registrations(pg_temp.eid(''01''))', 'not_event_organizer'),
  ('event_roster(pg_temp.eid(''06''))', 'not_event_organizer'),
  ('event_team(pg_temp.eid(''06''))', 'not_event_organizer'),
  ('certificate_list(pg_temp.eid(''04''))', 'not_event_organizer'),
  ('event_day_counts(pg_temp.eid(''06''))', 'not_event_organizer'),
  ('review_event(pg_temp.eid(''02''))', 'not_your_request'),
  ('decide_request(''event'', pg_temp.eid(''02''), true)', 'not_reviewer'),
  ('grant_admin(pg_temp.pid(''18''), pg_temp.inst())', 'not_super_admin'),
  ('list_admins()', 'not_super_admin'),
  ('read_change_log(null, 10)', 'not_super_admin'),
  ('admin_find_profiles(''Test'')', 'not_allowed_to_set_role'),
  ('admin_set_batch(pg_temp.pid(''17''), 2025::smallint, ''test reason'')', 'not_scope_admin'),
  ('set_event_questions(pg_temp.eid(''01''), ''[]'')', 'not_event_organizer'),
  ('set_event_options(pg_temp.eid(''01''), true)', 'not_event_organizer'),
  ('set_event_days(pg_temp.eid(''06''), ''[]'')', 'not_event_organizer'),
  ('set_event_role(pg_temp.eid(''06''), ''25FAKE00018'', ''event_admin'')', 'not_event_organizer'),
  ('check_in_by_ticket(pg_temp.eid(''06''), ''seedticket0617'')', 'not_event_organizer'),
  ('get_checkin_code(pg_temp.eid(''06''))', 'not_event_organizer'),
  ('create_event(''{}'')', 'not_allowed_to_create_events'),
  ('create_event_draft(''{}'')', 'not_allowed_to_create_events'),
  ('create_club(''{"name":"Check Club","lead":"25FAKE00018"}'')', 'not_scope_admin')) v(f, e);

-- ---------------------------------------------------------------------------
-- Guest
-- ---------------------------------------------------------------------------
select pg_temp.act('33');
select pg_temp.allowed('guest: signs up', $q$select public.complete_guest_signup(
  '{"full_name":"Test Outsider 33","college":"Test College","phone":"6000000033","consent":true}')$q$);
select pg_temp.refused('guest: blocked where guests are not allowed',
  $q$select public.register_for_event(pg_temp.eid('10'))$q$, 'guests_not_allowed');
select pg_temp.act('23');
select pg_temp.refused('guest: a Parul account cannot sign up as guest', $q$select public.complete_guest_signup(
  '{"full_name":"X Y","college":"Test College","phone":"6000000023","consent":true}')$q$, 'guest_has_parul_email');
select pg_temp.act('01');
select pg_temp.allowed('super admin: opens an event to guests', $q$select public.set_event_options(pg_temp.eid('10'), true)$q$);
select pg_temp.act('33');
select pg_temp.allowed('guest: registers where allowed', $q$select public.register_for_event(pg_temp.eid('10'))$q$);
select pg_temp.eq('guest: reads only their own profile and registration',
  $q$select (select count(*) from public.profiles) || '/' || (select count(*) from public.registrations)$q$, '1/1');
select pg_temp.eq('guest: reads no answers or scopes',
  $q$select (select count(*) from public.event_answers) || '/' || (select count(*) from public.admin_scopes)$q$, '0/0');
select pg_temp.eq('guest: has no roles', $q$select count(*) from public.my_roles()$q$, '0');
select pg_temp.refused('guest: cannot list registrations',
  $q$select * from public.event_registrations(pg_temp.eid('10'))$q$, 'not_event_organizer');
select pg_temp.refused('guest: cannot create events', $q$select public.create_event_draft('{}')$q$,
  'not_allowed_to_create_events');

-- ---------------------------------------------------------------------------
-- Event team: event_admin (25), coordinator (26), volunteer (23)
-- ---------------------------------------------------------------------------
select pg_temp.act('03');
select pg_temp.allowed('organiser: names an event admin',
  $q$select public.set_event_role(pg_temp.eid('06'), '25FAKE00025', 'event_admin')$q$);
select pg_temp.allowed('organiser: names a coordinator',
  $q$select public.set_event_role(pg_temp.eid('06'), '2400000000026', 'coordinator')$q$);
select pg_temp.allowed('organiser: asks a question on the live event', format(
  $q$select public.set_event_questions(pg_temp.eid('06'), %L)$q$,
  jsonb_build_array(jsonb_build_object('id', pg_temp.q(2), 'kind', 'short_text', 'label', 'Diet', 'required', false))));
select pg_temp.act('17');
select pg_temp.allowed('student: answers on the live event',
  $q$select public.answer_event_questions(pg_temp.eid('06'), jsonb_build_object(pg_temp.q(2), 'veg-17'))$q$);

select pg_temp.act('23');
select pg_temp.eq('volunteer: scan shows name, no ID',
  $q$select (r ->> 'status') || '|' || (r ->> 'full_name') || '|' || coalesce(r ->> 'student_id', 'none')
     from (select public.check_in_by_ticket(pg_temp.eid('06'), 'seedticket0617') r offset 0) x$q$,
  'ok|Test Student 17|none');
select pg_temp.allowed('volunteer: reads day counts', $q$select * from public.event_day_counts(pg_temp.eid('06'))$q$);
select pg_temp.eq('volunteer: has the volunteer role',
  $q$select count(*) from public.my_roles() where role = 'volunteer' and scope_id = pg_temp.eid('06')::text$q$, '1');

select pg_temp.act('26');
select pg_temp.eq('coordinator: scan shows the ID',
  $q$select public.check_in_by_ticket(pg_temp.eid('06'), 'seedticket0622') ->> 'student_id'$q$, '25FAKE00022');
select pg_temp.eq('coordinator: reads the roster', $q$select count(*) from public.event_roster(pg_temp.eid('06'))$q$, '3');

-- What neither of them may do, and may not read directly.
select pg_temp.act('23');
select pg_temp.refused('volunteer: refused ' || f, 'select * from public.' || f, 'not_event_organizer')
from unnest(array['event_registrations(pg_temp.eid(''06''))', 'export_event_registrations(pg_temp.eid(''06''))',
  'event_roster(pg_temp.eid(''06''))', 'event_team(pg_temp.eid(''06''))',
  'set_event_role(pg_temp.eid(''06''), ''25FAKE00018'', ''volunteer'')']) f;
select pg_temp.eq('volunteer: reads no one else''s profile or answers',
  $q$select (select count(*) from public.profiles where id <> auth.uid()) || '/' || (select count(*) from public.event_answers)$q$, '0/0');

select pg_temp.act('26');
select pg_temp.refused('coordinator: refused ' || f, 'select * from public.' || f, 'not_event_organizer')
from unnest(array['event_registrations(pg_temp.eid(''06''))', 'export_event_registrations(pg_temp.eid(''06''))',
  'event_team(pg_temp.eid(''06''))', 'set_event_role(pg_temp.eid(''06''), ''25FAKE00018'', ''volunteer'')',
  'get_checkin_code(pg_temp.eid(''06''))', 'set_event_questions(pg_temp.eid(''06''), ''[]'')']) f;
select pg_temp.eq('coordinator: reads no one else''s profile or answers',
  $q$select (select count(*) from public.profiles where id <> auth.uid()) || '/' || (select count(*) from public.event_answers)$q$, '0/0');

select pg_temp.act('25');
select pg_temp.eq('event_admin: lists registrations with phone and answer',
  $q$select count(*) || '|' || max(phone) filter (where user_id = pg_temp.pid('17')) || '|' ||
       max(answers ->> pg_temp.q(2)::text) from public.event_registrations(pg_temp.eid('06'))$q$, '3|6000000017|veg-17');
select pg_temp.allowed('event_admin: downloads the list', $q$select * from public.export_event_registrations(pg_temp.eid('06'))$q$);
select pg_temp.allowed('event_admin: shows the check-in code',
  $q$select set_config('staging.code', public.get_checkin_code(pg_temp.eid('06')), true)$q$);
select pg_temp.refused('event_admin: nothing on another event',
  $q$select * from public.event_registrations(pg_temp.eid('01'))$q$, 'not_event_organizer');
select pg_temp.eq('event_admin: cannot approve their event',
  $q$select public.can_review_event(pg_temp.eid('06'))$q$, 'false');
select pg_temp.eq('event_admin: reads no one else''s profile directly',
  $q$select count(*) from public.profiles where id <> auth.uid()$q$, '0');

select pg_temp.act('19');
select pg_temp.allowed('student: registers for the live event', $q$select public.register_for_event(pg_temp.eid('06'))$q$);
select pg_temp.eq('student: self check-in with the code',
  $q$select public.self_check_in(pg_temp.eid('06'), current_setting('staging.code', true)) ->> 'status'$q$, 'ok');
select pg_temp.refused('student: wrong check-in code',
  $q$select public.self_check_in(pg_temp.eid('06'), 'nonsense')$q$, 'invalid_checkin_code');

-- ---------------------------------------------------------------------------
-- Club team (11), member who is not on the team (13)
-- ---------------------------------------------------------------------------
select pg_temp.act('11');
select pg_temp.eq('club team: has the club role',
  $q$select count(*) from public.my_roles() where role = 'club_admin' and scope_id = pg_temp.cid('01')::text$q$, '1');
select pg_temp.eq('club team: lists registrations of a club event',
  $q$select count(*) from public.event_registrations(pg_temp.eid('03'))$q$, '7');
select pg_temp.refused('club team: not another club''s event',
  $q$select * from public.event_registrations(pg_temp.eid('05'))$q$, 'not_event_organizer');
select pg_temp.allowed('club team: saves a draft', format($q$select public.create_event_draft(%L)$q$,
  jsonb_build_object('title', 'Check Club Draft', 'venue', 'Lab', 'club_id', pg_temp.cid('01'),
    'starts_at', now() + interval '2 days', 'ends_at', now() + interval '2 days 1 hour')));
select pg_temp.refused('club team: cannot approve its own event',
  $q$select public.decide_request('event', pg_temp.eid('02'), true)$q$, 'not_reviewer');
select pg_temp.eq('club team: reads no one else''s profile directly',
  $q$select count(*) from public.profiles where id <> auth.uid()$q$, '0');
select pg_temp.act('13');
select pg_temp.refused('club member off the team: no registration list',
  $q$select * from public.event_registrations(pg_temp.eid('03'))$q$, 'not_event_organizer');
select pg_temp.eq('club member off the team: no club role', $q$select count(*) from public.my_roles()$q$, '0');

-- ---------------------------------------------------------------------------
-- Faculty host (03)
-- ---------------------------------------------------------------------------
select pg_temp.act('03');
select pg_temp.eq('faculty: lists own event with phone and answer',
  $q$select max(phone) filter (where user_id = pg_temp.pid('17')) || '|' || max(answers ->> pg_temp.q(1)::text)
       filter (where user_id = pg_temp.pid('17')) from public.event_registrations(pg_temp.eid('01'))$q$,
  '6000000017|secret-17');
select pg_temp.eq('faculty: reads no profile or answer directly',
  $q$select (select count(*) from public.profiles where id <> auth.uid()) || '/' || (select count(*) from public.event_answers)$q$, '0/0');
select pg_temp.refused('faculty: not a club''s event',
  $q$select * from public.event_registrations(pg_temp.eid('05'))$q$, 'not_event_organizer');
select pg_temp.eq('faculty: certificate list of own finished event',
  $q$select count(*) from public.certificate_list(pg_temp.eid('04'))$q$, '2');
select pg_temp.refused('faculty: no certificate decision for someone who did not come',
  $q$select public.set_certificate_decision(pg_temp.eid('06'), pg_temp.pid('12'), 'give', 'test reason')$q$, 'not_attended');
select pg_temp.allowed('faculty: saves a draft', format($q$select public.create_event_draft(%L)$q$,
  jsonb_build_object('title', 'Check Points Talk', 'venue', 'Lab', 'department_id', pg_temp.dept('A'),
    'starts_at', now() + interval '1 hour', 'ends_at', now() + interval '2 hours')));
select pg_temp.allowed('faculty: submits it', $q$select public.submit_event(pg_temp.event('Check Points Talk'))$q$);
select pg_temp.refused('faculty: cannot approve it',
  $q$select public.decide_request('event', pg_temp.event('Check Points Talk'), true)$q$, 'not_reviewer');
select pg_temp.allowed('faculty: publishes directly the old way', format($q$select public.create_event(%L)$q$,
  jsonb_build_object('title', 'Check Direct Talk', 'venue', 'Lab',
    'starts_at', now() + interval '1 hour', 'ends_at', now() + interval '2 hours')));
select pg_temp.allowed('faculty: opens it to guests',
  $q$select public.set_event_options(pg_temp.event('Check Points Talk'), true)$q$);
select pg_temp.allowed('faculty: makes a draft two days long', format(
  $q$select public.set_event_days(pg_temp.eid('07'), %L)$q$,
  jsonb_build_array(
    jsonb_build_object('starts_at', now() + interval '20 days', 'ends_at', now() + interval '20 days 2 hours'),
    jsonb_build_object('starts_at', now() + interval '21 days', 'ends_at', now() + interval '21 days 2 hours'))));
select pg_temp.eq('faculty: the draft has two days',
  $q$select count(*) from public.event_day_counts(pg_temp.eid('07'))$q$, '2');

-- ---------------------------------------------------------------------------
-- Department admins: A (04), B (05), C (06)
-- ---------------------------------------------------------------------------
select pg_temp.act('04');
select pg_temp.eq('AD A: administers department A only',
  $q$select string_agg(d::text, ',') = pg_temp.dept('A')::text from public.my_admin_departments() d$q$, 'true');
select pg_temp.eq('AD A: queue has department A requests, not university or C',
  $q$select (select count(*) from public.review_queue() where title in ('Test Club Night Pending', 'Check Points Talk'))
       || '/' || (select count(*) from public.review_queue() where title in ('Test University Pending', 'Test Dept C Pending'))$q$,
  '2/0');
select pg_temp.eq('AD A: reads a request',
  $q$select public.review_event(pg_temp.eid('02')) ->> 'title'$q$, 'Test Club Night Pending');
select pg_temp.refused('AD A: not a university event',
  $q$select public.decide_request('event', pg_temp.eid('11'), true)$q$, 'not_your_request');
select pg_temp.refused('AD A: not a department C event',
  $q$select public.decide_request('event', pg_temp.eid('12'), true)$q$, 'not_your_request');
select pg_temp.allowed('AD A: approves a department A event',
  $q$select public.decide_request('event', pg_temp.event('Check Points Talk'), true)$q$);
select pg_temp.eq('AD A: lists registrations of a department A event',
  $q$select max(phone) filter (where user_id = pg_temp.pid('17')) from public.event_registrations(pg_temp.eid('01'))$q$,
  '6000000017');
select pg_temp.eq('AD A: reads no profile or answer directly',
  $q$select (select count(*) from public.profiles where id <> auth.uid()) || '/' || (select count(*) from public.event_answers)$q$, '0/0');
select pg_temp.eq('AD A: reads only own scope', $q$select count(*) from public.admin_scopes$q$, '1');
select pg_temp.refused('AD A: not a department C registration list',
  $q$select * from public.event_registrations(pg_temp.eid('05'))$q$, 'not_event_organizer');
select pg_temp.allowed('AD A: raises the helper limit',
  $q$select public.set_event_helper_limit(pg_temp.eid('06'), 12::smallint)$q$);
select pg_temp.allowed('AD A: corrects a batch in the department',
  $q$select public.admin_set_batch(pg_temp.pid('17'), 2024::smallint, 'test correction')$q$);
select pg_temp.refused('AD A: not a batch outside the department',
  $q$select public.admin_set_batch(pg_temp.pid('14'), 2024::smallint, 'test correction')$q$, 'not_scope_admin');
select pg_temp.refused('AD A: cannot grant admin',
  $q$select public.grant_admin(pg_temp.pid('07'), pg_temp.inst())$q$, 'not_super_admin');
select pg_temp.refused('AD A: cannot list admins', $q$select * from public.list_admins()$q$, 'not_super_admin');
select pg_temp.act('05');
select pg_temp.refused('AD B: not a department A list',
  $q$select * from public.event_registrations(pg_temp.eid('01'))$q$, 'not_event_organizer');
select pg_temp.refused('AD B: not a department A request',
  $q$select public.review_event(pg_temp.eid('02'))$q$, 'not_your_request');
select pg_temp.act('06');
select pg_temp.eq('AD C: may review its own department', $q$select public.can_review_event(pg_temp.eid('12'))$q$, 'true');

-- ---------------------------------------------------------------------------
-- Super admin (01), institute admin (07), old global admin (02)
-- ---------------------------------------------------------------------------
select pg_temp.act('01');
select pg_temp.allowed('super admin: grants an institute',
  $q$select public.grant_admin(pg_temp.pid('07'), pg_temp.inst())$q$);
select pg_temp.eq('super admin: lists admins',
  $q$select count(*) from public.list_admins() where user_id::text like '5eed0000-%'$q$, '4');
select pg_temp.eq('super admin: reads no profile or answer directly',
  $q$select (select count(*) from public.profiles where id <> auth.uid()) || '/' || (select count(*) from public.event_answers)$q$, '0/0');
select pg_temp.eq('super admin: lists any event',
  $q$select count(*) > 0 from public.event_registrations(pg_temp.eid('05'))$q$, 'true');

select pg_temp.act('07');
select pg_temp.eq('institute admin: has both departments of the institute, not C',
  $q$select count(*) filter (where d in (pg_temp.dept('A'), pg_temp.dept('B'))) || '/' ||
       count(*) filter (where d = pg_temp.dept('C')) from public.my_admin_departments() d$q$, '2/0');
select pg_temp.eq('institute admin: lists a department A event',
  $q$select count(*) > 0 from public.event_registrations(pg_temp.eid('01'))$q$, 'true');
select pg_temp.refused('institute admin: not another institute''s event',
  $q$select * from public.event_registrations(pg_temp.eid('05'))$q$, 'not_event_organizer');
select pg_temp.eq('institute admin: cannot approve university or other institute events',
  $q$select public.can_review_event(pg_temp.eid('11'))::text || public.can_review_event(pg_temp.eid('12'))::text$q$,
  'falsefalse');
select pg_temp.eq('institute admin: reads no one else''s profile directly',
  $q$select count(*) from public.profiles where id <> auth.uid()$q$, '0');

select pg_temp.act('02');
select pg_temp.eq('old admin: still lists any event',
  $q$select count(*) > 0 from public.event_registrations(pg_temp.eid('05'))$q$, 'true');
select pg_temp.refused('old admin: cannot approve a university event',
  $q$select public.decide_request('event', pg_temp.eid('11'), true)$q$, 'not_your_request');
select pg_temp.refused('old admin: cannot grant admin',
  $q$select public.grant_admin(pg_temp.pid('03'), pg_temp.inst())$q$, 'not_super_admin');
select pg_temp.refused('old admin: cannot demote an institute admin',
  $q$select public.set_role(pg_temp.pid('07'), 'student')$q$, 'not_allowed_to_set_role');

select pg_temp.act('01');
select pg_temp.allowed('super admin: approves a university event',
  $q$select public.decide_request('event', pg_temp.eid('11'), true)$q$);
select pg_temp.allowed('super admin: revokes the institute',
  $q$select public.revoke_admin(scope_id) from public.list_admins() where user_id = pg_temp.pid('07')$q$);
select pg_temp.act(null);
select pg_temp.eq('revoked admin is faculty again',
  $q$select role::text from public.profiles where id = pg_temp.pid('07')$q$, 'faculty');

-- ---------------------------------------------------------------------------
-- Points: only for events approved through review, never for guests
-- ---------------------------------------------------------------------------
select pg_temp.act(n), pg_temp.allowed('register for ' || t, format('select public.register_for_event(pg_temp.event(%L))', t))
from (values ('18', 'Check Points Talk'), ('18', 'Check Direct Talk'), ('33', 'Check Points Talk')) v(n, t);
select pg_temp.act(null);
update public.events set starts_at = now() - interval '30 minutes', ends_at = now() + interval '1 hour'
where title in ('Check Points Talk', 'Check Direct Talk');
select set_config('staging.tickets', (
  select jsonb_object_agg(e.title || right(r.user_id::text, 2), r.ticket_code)::text
  from public.registrations r join public.events e on e.id = r.event_id
  where e.title in ('Check Points Talk', 'Check Direct Talk')), true);
select pg_temp.act('03');
select pg_temp.allowed('organiser: scans ' || k, format(
  $q$select public.check_in_by_ticket(pg_temp.event(%L), current_setting('staging.tickets')::jsonb ->> %L)$q$, t, t || k))
from (values ('Check Points Talk', '18'), ('Check Points Talk', '33'), ('Check Direct Talk', '18')) v(t, k);
select pg_temp.allowed('organiser: completes the reviewed event',
  $q$select public.complete_event(pg_temp.event('Check Points Talk'))$q$);
select pg_temp.allowed('organiser: completes the direct event',
  $q$select public.complete_event(pg_temp.event('Check Direct Talk'))$q$);
select pg_temp.act(null);
select pg_temp.eq('points: student of the reviewed event only, not the guest',
  $q$select string_agg(right(user_id::text, 2), ',') from public.point_awards
     where event_id = pg_temp.event('Check Points Talk')$q$, '18');
select pg_temp.eq('points: none for direct publishing',
  $q$select count(*) from public.point_awards where event_id = pg_temp.event('Check Direct Talk')$q$, '0');

-- ---------------------------------------------------------------------------
-- Result
-- ---------------------------------------------------------------------------
select name, detail from results where not ok order by n;
select count(*) as checks, count(*) filter (where not ok) as failed from results;
select count(*) filter (where not ok) > 0 as any_failed from results \gset

rollback;

\if :any_failed
do $$ begin raise exception 'staging checks failed, see the rows above'; end $$;
\endif
