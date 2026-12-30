-- STAGING ONLY. Fake data at schema 20270103000001, for rehearsing migrations 20270104..07.
-- Run once: psql -v ON_ERROR_STOP=1 -f staging/seed.sql   (then migrate, then staging/checks.sql)
-- Everyone here is invented. Emails are test.*, IDs contain FAKE, phones are mostly zeros
-- (the phone rule needs a first digit of 6 to 9, so they read 60000000NN).
-- People:  5eed0000-0000-0000-0000-0000000000NN
--   01 super admin, 02 old global admin, 03 faculty (host), 04 approver who was faculty,
--   05 approver who was a student, 06 staff approver with no record of being faculty, 07 spare faculty,
--   11..26 students, 31 unverified student, 32 never signed up, 33..34 outside (future guests)
-- Events:  e5eed000-0000-0000-0000-0000000000NN
-- There is no points table before 20270105, so points come from the backfill of the completed events.

begin;

do $$
begin
  if exists (select 1 from auth.users where id::text like '5eed0000-%') then
    raise exception 'staging seed already applied';
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'admin_scopes') then
    raise exception 'this seed is for the schema before 20270104000001';
  end if;
end;
$$;

create function pg_temp.pid(n text) returns uuid language sql as $$ select ('5eed0000-0000-0000-0000-0000000000' || n)::uuid $$;
create function pg_temp.eid(n text) returns uuid language sql as $$ select ('e5eed000-0000-0000-0000-0000000000' || n)::uuid $$;
create function pg_temp.cid(n text) returns uuid language sql as $$ select ('c5eed000-0000-0000-0000-0000000000' || n)::uuid $$;
create function pg_temp.inst(n text) returns smallint language sql as $$ select id from public.institutes where name = n $$;
create function pg_temp.dept(n text) returns smallint language sql as $$ select id from public.departments where name = 'Test Department ' || n $$;

insert into public.departments (institute_id, name) values
  (pg_temp.inst('Parul Institute of Engineering and Technology'), 'Test Department A'),
  (pg_temp.inst('Parul Institute of Engineering and Technology'), 'Test Department B'),
  (pg_temp.inst('Parul Institute of Technology'), 'Test Department C');

-- ---------------------------------------------------------------------------
-- Accounts. The auth trigger makes the profile rows.
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data,
                        raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', pg_temp.pid(k), 'authenticated', 'authenticated',
       'test.seed' || k || case
         when k in ('33', '34') then '@example.com'
         when k = '31' then '@example.org'
         else '@paruluniversity.ac.in' end,
       now(), '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('name', title || ' ' || k::int), now(), now(), '', '', '', ''
from (
  select k, case
    when k in ('01') then 'Test Super Admin'
    when k in ('02') then 'Test Old Admin'
    when k in ('03', '07') then 'Test Faculty'
    when k in ('04', '05', '06') then 'Test Approver'
    when k in ('33', '34') then 'Test Outsider'
    else 'Test Student' end as title
  from unnest(array['01','02','03','04','05','06','07','11','12','13','14','15','16','17','18','19','20',
                    '21','22','23','24','25','26','31','32','33','34']) k
) x;

-- Staff.
update public.profiles
set is_staff = true, staff_mis_id = 'FAKE-' || right(id::text, 2), designation = 'Test Designation',
    institute_id = pg_temp.inst('Parul Institute of Engineering and Technology'),
    phone = '60000000' || right(id::text, 2), personal_email = 'test.staff' || right(id::text, 2) || '@example.com',
    consent_at = now(), onboarded_at = now()
where id in (select pg_temp.pid(k) from unnest(array['01','02','03','04','06','07']) k);

-- Students: 11..26 and 05 verified, 31 unverified. 14 and 15 belong to institute 2.
update public.profiles
set student_id = '25FAKE000' || right(id::text, 2),
    institute_id = pg_temp.inst(case when right(id::text, 2) in ('14', '15')
                     then 'Parul Institute of Technology' else 'Parul Institute of Engineering and Technology' end),
    course = 'B.Tech CSE', year = 2, semester = 3, residence = 'hosteller',
    phone = '60000000' || right(id::text, 2),
    personal_email = coalesce(personal_email, 'test.personal' || right(id::text, 2) || '@example.com'),
    consent_at = now(), onboarded_at = now()
where id in (select pg_temp.pid(k) from unnest(array['05','11','12','13','14','15','16','17','18','19','20',
                                                     '21','22','23','24','25','26','31']) k);
-- One long numeric ID, so the batch rule is tried on both kinds.
update public.profiles set student_id = '2400000000026' where id = pg_temp.pid('26');

-- Old roles.
update public.profiles set role = 'super_admin' where id = pg_temp.pid('01');
update public.profiles set role = 'admin' where id = pg_temp.pid('02');
update public.profiles set role = 'faculty'
where id in (pg_temp.pid('03'), pg_temp.pid('04'), pg_temp.pid('07'));
update public.profiles set role = 'ad', department_id = pg_temp.dept('A') where id = pg_temp.pid('04');
update public.profiles set role = 'ad', department_id = pg_temp.dept('B') where id = pg_temp.pid('05');
update public.profiles set role = 'ad', department_id = pg_temp.dept('C') where id = pg_temp.pid('06');
-- 06 became an approver before role changes were logged.
delete from public.change_log where action = 'role_changed' and person_id = pg_temp.pid('06');

-- ---------------------------------------------------------------------------
-- Clubs. Team members become 'club_lead' through the triggers.
-- ---------------------------------------------------------------------------
insert into public.clubs (id, name, description, department_id, lead_id, status, decided_by, decided_at) values
  (pg_temp.cid('01'), 'Test Tech Club', 'Fake club', pg_temp.dept('A'), pg_temp.pid('11'), 'approved', pg_temp.pid('02'), now()),
  (pg_temp.cid('02'), 'Test Arts Club', 'Fake club', pg_temp.dept('C'), pg_temp.pid('14'), 'approved', pg_temp.pid('02'), now()),
  (pg_temp.cid('03'), 'Test Waiting Club', 'Fake club', pg_temp.dept('A'), pg_temp.pid('16'), 'pending', null, null),
  (pg_temp.cid('04'), 'Test Refused Club', 'Fake club', pg_temp.dept('B'), pg_temp.pid('16'), 'rejected', pg_temp.pid('02'), now());

insert into public.club_members (club_id, user_id, is_team) values
  (pg_temp.cid('01'), pg_temp.pid('11'), true), (pg_temp.cid('01'), pg_temp.pid('12'), true),
  (pg_temp.cid('01'), pg_temp.pid('13'), false),
  (pg_temp.cid('02'), pg_temp.pid('14'), true), (pg_temp.cid('02'), pg_temp.pid('15'), true);

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
insert into public.events (id, title, description, venue, starts_at, ends_at, department_id, club_id, creator_id,
                           creator_role, organizer_name, status, is_verified, seat_limit, decided_by, decided_at,
                           completed_at, completed_by)
select pg_temp.eid(k), title, 'Fake event', 'Test Hall', now() + s, now() + e,
       case when dept is null then null else pg_temp.dept(dept) end,
       case when club is null then null else pg_temp.cid(club) end,
       pg_temp.pid(creator), role::public.app_role, 'Test Organiser', status::public.event_status,
       status in ('published', 'completed'), seats,
       case when status in ('published', 'completed', 'rejected') then pg_temp.pid('02') end,
       case when status in ('published', 'completed', 'rejected') then now() end,
       case when status = 'completed' then now() + e end,
       case when status = 'completed' then pg_temp.pid(creator) end
from (values
  ('01', 'Test Seminar Full',      'A',  null, '03', 'faculty',     'published', interval '5 days',   interval '5 days 2 hours',  2),
  ('02', 'Test Club Night Pending', 'A', '01', '11', 'club_lead',   'pending',   interval '6 days',   interval '6 days 2 hours',  null::integer),
  ('03', 'Test Club Workshop Done', 'A', '01', '11', 'club_lead',   'completed', interval '-5 days',  interval '-5 days 3 hours', null),
  ('04', 'Test Three Day Camp Done', 'A', null, '03', 'faculty',    'completed', interval '-10 days', interval '-8 days',         null),
  ('05', 'Test Three Day Fest',     'C', '02', '14', 'club_lead',   'published', interval '8 days',   interval '10 days',         null),
  ('06', 'Test Live Lab',           'A', null, '03', 'faculty',     'published', interval '-1 hour',  interval '3 hours',         null),
  ('07', 'Test Draft Talk',         'A', null, '03', 'faculty',     'draft',     interval '7 days',   interval '7 days 1 hour',   null),
  ('08', 'Test Refused Talk',       'B', null, '03', 'faculty',     'rejected',  interval '7 days',   interval '7 days 1 hour',   null),
  ('09', 'Test Cancelled Meet',     'A', null, '03', 'faculty',     'cancelled', interval '9 days',   interval '9 days 1 hour',   null),
  ('10', 'Test University Day',    null, null, '01', 'super_admin', 'published', interval '12 days',  interval '12 days 4 hours', null),
  ('11', 'Test University Pending', null, null, '03', 'faculty',    'pending',   interval '13 days',  interval '13 days 1 hour',  null),
  ('12', 'Test Dept C Pending',     'C', null, '03', 'faculty',     'pending',   interval '14 days',  interval '14 days 1 hour',  null)
) v(k, title, dept, club, creator, role, status, s, e, seats);

-- ---------------------------------------------------------------------------
-- Registrations, waiting list, helpers
-- ---------------------------------------------------------------------------
insert into public.registrations (event_id, user_id, ticket_code, status)
select pg_temp.eid(e), pg_temp.pid(p), 'seedticket' || e || p, s::public.registration_status
from (values
  ('01','17','registered'), ('01','18','registered'), ('01','21','cancelled'),
  ('03','17','registered'), ('03','18','registered'), ('03','19','registered'), ('03','20','registered'),
  ('03','21','registered'), ('03','03','registered'), ('03','31','registered'),
  ('04','17','registered'), ('04','22','registered'),
  ('05','19','registered'),
  ('06','17','registered'), ('06','18','registered'), ('06','22','registered'),
  ('10','17','registered')
) v(e, p, s);

insert into public.registrations (event_id, user_id, ticket_code, status, waiting_since, waiting_seq)
select pg_temp.eid('01'), pg_temp.pid(p), 'seedticket01' || p, 'waiting', now(), nextval('public.registrations_waiting_seq')
from unnest(array['19','20']) p;

insert into public.event_helpers (event_id, user_id, added_by)
select pg_temp.eid(e), pg_temp.pid(p), pg_temp.pid(b)
from (values ('01','23','03'), ('03','21','11'), ('06','23','03'), ('06','24','03')) v(e, p, b);

-- ---------------------------------------------------------------------------
-- Attendance and certificates
-- ---------------------------------------------------------------------------
insert into public.attendance (registration_id, mode, scanned_by, checked_in_at)
select r.id, v.mode::public.attendance_mode,
       case when v.mode = 'self' then null else e.creator_id end,
       e.starts_at + interval '5 minutes'
from (values
  ('03','17','scan'), ('03','18','self'), ('03','19','manual'), ('03','21','scan'), ('03','03','scan'),
  ('03','31','scan'), ('04','17','scan'), ('04','22','scan'), ('06','18','scan')
) v(e, p, mode)
join public.registrations r on r.event_id = pg_temp.eid(v.e) and r.user_id = pg_temp.pid(v.p)
join public.events e on e.id = r.event_id;

insert into public.certificates (attendance_id, snapshot)
select a.id, jsonb_build_object('student_name', p.full_name, 'student_id', p.student_id,
         'verification_status', p.verification_status, 'event_title', e.title,
         'event_starts_at', e.starts_at, 'venue', e.venue, 'issuer', e.organizer_name)
from public.attendance a
join public.registrations r on r.id = a.registration_id
join public.events e on e.id = r.event_id
join public.profiles p on p.id = r.user_id
where e.status = 'completed';

commit;

select 'staging seed applied' as result,
       (select count(*) from public.profiles where id::text like '5eed0000-%') as people,
       (select count(*) from public.events where id::text like 'e5eed000-%') as events;
