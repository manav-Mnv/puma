-- T25: shorter sign-up, registration details on first "I'm going",
-- drop gender, and 39 official institutes + Other.
begin;
select plan(8);

-- 1. Gender column and enum are back (ADR-020).
select is(
  (select count(*)::int from information_schema.columns
   where table_schema = 'public' and table_name = 'profiles' and column_name = 'gender'),
  1,
  'profiles.gender column is back'
);
select is(
  (select count(*)::int from pg_type t join pg_namespace n on n.oid = t.typnamespace
   where n.nspname = 'public' and t.typname = 'gender'),
  1,
  'public.gender enum is back'
);

-- 2. All 39 official institutes + Other exist, and old "&" names were renamed.
select is(
  (select count(*)::int from public.institutes where not is_other),
  39,
  '39 official institutes present'
);
select ok(
  exists (select 1 from public.institutes where name = 'Parul Institute of Engineering and Technology')
  and not exists (select 1 from public.institutes where name = 'Parul Institute of Engineering & Technology'),
  'PIET renamed in place without deleting'
);

-- 3. Short sign-up works and ignores legacy gender field.
insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000251', 'short25@paruluniversity.ac.in', now(), '{}', '{"full_name":"Short Student"}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000251","role":"authenticated"}', true);

select lives_ok(
  $$ select public.complete_onboarding(jsonb_build_object(
    'full_name', 'Short Student',
    'student_id', '25UG030251',
    'institute_id', (select id from public.institutes where name = 'Parul Institute of Technology'),
    'gender', 'prefer_not_to_say',
    'consent', true
  )) $$,
  'short student sign-up succeeds and ignores legacy gender'
);

-- 4. Duplicate student ID is still blocked.
reset role;
insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000252', 'dup25@paruluniversity.ac.in', now(), '{}', '{"full_name":"Dup Student"}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000252","role":"authenticated"}', true);

select throws_ok(
  $$ select public.complete_onboarding(jsonb_build_object(
    'full_name', 'Dup Student',
    'student_id', '25UG030251',
    'institute_id', (select id from public.institutes where name = 'Parul Institute of Technology'),
    'consent', true
  )) $$,
  '23505',
  'student_id_taken',
  'duplicate student ID still rejected'
);

-- 5. Direct register_for_event fails with registration_details_missing until second part is saved.
reset role;
insert into public.events (id, creator_id, creator_role, title, venue, starts_at, ends_at, status)
values (
  '00000000-0000-0000-0000-00000000e251',
  '00000000-0000-0000-0000-000000000251',
  'faculty',
  'T25 Test Event', 'Hall 1', now() + interval '1 day', now() + interval '1 day 2 hours', 'published'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000251","role":"authenticated"}', true);

select throws_ok(
  $$ select public.register_for_event('00000000-0000-0000-0000-00000000e251') $$,
  '42501',
  'registration_details_missing',
  'register_for_event blocks short profile without registration details'
);

-- 6. Saving registration details unblocks registration.
select lives_ok(
  $$ select public.save_registration_details(jsonb_build_object(
    'course', 'B.Tech CSE',
    'year', 1,
    'semester', 1,
    'phone', '9876543210',
    'residence', 'hosteller'
  ));
  select public.register_for_event('00000000-0000-0000-0000-00000000e251'); $$,
  'register_for_event succeeds after save_registration_details'
);

select * from finish();
rollback;
