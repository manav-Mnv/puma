-- T47: a student ID alone does not make an outside account a student.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- f0 host, e1 outside Gmail user.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-0000000050f0', 't50f@paruluniversity.ac.in', now(), '{"name":"Host"}'),
  ('00000000-0000-0000-0000-0000000050e1', 't50e@gmail.com', now(), '{"name":"Outsider"}');

update public.profiles set role = 'faculty', institute_id = 1, consent_at = now(), onboarded_at = now(),
  is_staff = true, staff_mis_id = 'EMP950', designation = 'Prof', phone = '9876543210', personal_email = 't50h@gmail.com'
where id = '00000000-0000-0000-0000-0000000050f0';

insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, status, is_verified, guests_allowed)
select t, 'Hall', now() + interval '1 day', now() + interval '1 day 2 hours',
  '00000000-0000-0000-0000-0000000050f0', 'faculty', 'published', true, g
from (values ('T50 Students', false), ('T50 Open', true)) x(t, g);

create function pg_temp.event(n text) returns uuid language sql security definer as $$ select id from public.events where title = n $$;
create function pg_temp.awards() returns int language sql security definer as $$
  select count(*)::int from public.point_awards where user_id = '00000000-0000-0000-0000-0000000050e1';
$$;
create function pg_temp.award() returns void language sql security definer as $$
  insert into public.point_awards (user_id, event_id, reason, points, days)
  values ('00000000-0000-0000-0000-0000000050e1', pg_temp.event('T50 Open'), 'attended', 10, 1);
$$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000050e1","role":"authenticated"}', true);

select lives_ok($$ select public.complete_signup(jsonb_build_object('full_name', 'Out Sider',
  'student_id', '25UG500001', 'institute_id', 1, 'gender', 'prefer_not_to_say', 'programme', 'B.Tech',
  'programme_years', 4, 'semester', 3, 'phone', '9876543210', 'residence', 'hosteller', 'consent', true,
  'department_id', (select id from public.departments where institute_id = 1 limit 1))) $$,
  'An outside account can still sign up with a student ID');
select throws_ok($$ select public.register_with_answers(pg_temp.event('T50 Students')) $$,
  '42501', 'guests_not_allowed', 'An unverified ID does not open a student-only event');
select lives_ok($$ select public.register_with_answers(pg_temp.event('T50 Open')) $$,
  'An event that allows guests is still open');
select pg_temp.award();
select is(pg_temp.awards(), 0, 'No points while unverified');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000050f0","role":"authenticated"}', true);
select ok((select is_guest from public.event_registrations(pg_temp.event('T50 Open'))),
  'The organiser sees an unverified account as a guest');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000050e1","role":"authenticated"}', true);
select ok(not has_function_privilege('authenticated', 'public.is_unverified_outsider(uuid)', 'execute'),
  'The helper is not callable');

reset role;
update auth.users set email = 't50e@paruluniversity.ac.in' where id = '00000000-0000-0000-0000-0000000050e1';
select is((select verification_status::text from public.profiles where id = '00000000-0000-0000-0000-0000000050e1'),
  'verified', 'Linking a Parul email verifies the account');
set local role authenticated;

select lives_ok($$ select public.register_with_answers(pg_temp.event('T50 Students')) $$,
  'A verified student can register');
select pg_temp.award();
select is(pg_temp.awards(), 1, 'A verified student earns points');

select * from finish();
rollback;
