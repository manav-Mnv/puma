-- T21: indexes on every foreign key, push sent in batches, old notifications purged.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

select is_empty($$
  select c.conrelid::regclass::text, c.conname
  from pg_constraint c
  where c.contype = 'f' and c.connamespace = 'public'::regnamespace
    and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
$$, 'Every foreign key has an index');

-- 150 students, each with a phone, registered for one live event.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'prof@paruluniversity.ac.in', now(), '{"name":"Prof"}');
update public.profiles set role = 'faculty' where id = '00000000-0000-0000-0000-0000000000f1';
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0001-' || lpad(g::text, 12, '0'))::uuid, 'batch' || g || '@gmail.com', now(),
       jsonb_build_object('name', 'Batch ' || g)
from generate_series(1, 150) g;
insert into public.events (id, title, venue, starts_at, ends_at, creator_id, creator_role, status, is_verified, checkin_code)
values ('00000000-0000-0000-0000-0000000000e1', 'Big Talk', 'Hall 1', now() + interval '1 hour',
        now() + interval '2 hours', '00000000-0000-0000-0000-0000000000f1', 'faculty', 'published', true, 'code1'),
       ('00000000-0000-0000-0000-0000000000e2', 'Done Talk', 'Hall 2', now() - interval '1 hour',
        now() + interval '1 hour', '00000000-0000-0000-0000-0000000000f1', 'faculty', 'published', true, 'code2');
insert into public.registrations (event_id, user_id)
select e.id, p.id from public.profiles p, public.events e
where p.personal_email like 'batch%@gmail.com'
  and e.id in ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2');
insert into public.attendance (registration_id, mode)
select id, 'self' from public.registrations where event_id = '00000000-0000-0000-0000-0000000000e2';
update public.profiles set push_tokens = jsonb_build_array('ExponentPushToken[b' || right(id::text, 6) || ']')
where personal_email like 'batch%@gmail.com';

-- Requests queued since the last call, and the messages inside them.
create temp table seen (id bigint);
create function pg_temp.new_pushes() returns text language plpgsql as $$
declare v text;
begin
  select count(*) || ' requests, ' || coalesce(sum(jsonb_array_length(convert_from(q.body, 'utf8')::jsonb)), 0) || ' messages, '
         || coalesce(max(jsonb_array_length(convert_from(q.body, 'utf8')::jsonb)), 0) || ' at most'
  into v from net.http_request_queue q where q.id not in (select s.id from seen s);
  insert into seen select q.id from net.http_request_queue q;
  return v;
end $$;
select pg_temp.new_pushes();

select is(public.send_event_reminders() >= 1, true, 'Reminders go out');
select is(pg_temp.new_pushes(), '2 requests, 150 messages, 100 at most', 'Reminders are pushed 100 at a time');

update public.events set venue = 'Hall 9' where id = '00000000-0000-0000-0000-0000000000e1';
select is(pg_temp.new_pushes(), '2 requests, 150 messages, 100 at most', 'A venue change is pushed 100 at a time');
update public.events set status = 'cancelled' where id = '00000000-0000-0000-0000-0000000000e1';
select is(pg_temp.new_pushes(), '2 requests, 150 messages, 100 at most', 'A cancellation is pushed 100 at a time');
select is((select count(*)::int from public.notifications where kind = 'event_changed' and critical), 300,
  'Everyone still gets both alerts in the inbox');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select is(public.complete_event('00000000-0000-0000-0000-0000000000e2') ->> 'issued', '150', 'Certificates are issued');
reset role;
select is(pg_temp.new_pushes(), '2 requests, 150 messages, 100 at most', 'Certificates are pushed 100 at a time');
select is((select count(distinct user_id)::int from public.notifications where kind = 'certificate'), 150,
  'Each attendee gets their own certificate notification');
select is((select count(*)::int from public.notifications n
           join public.certificates c on n.link = '/certificates/' || c.serial
           join public.attendance a on a.id = c.attendance_id
           join public.registrations r on r.id = a.registration_id and r.user_id = n.user_id), 150,
  'Every link opens that student''s own certificate');

update public.notifications set created_at = now() - interval '91 days'
where user_id = '00000000-0000-0000-0001-000000000001';
select ok(public.purge_old_notifications() > 0, 'Old notifications are purged');
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0001-000000000001'), 0,
  'Only the 91-day-old ones are gone');

set local role authenticated;
select throws_ok($$ select public.purge_old_notifications() $$, '42501', null, 'Users cannot purge');
reset role;

select * from finish();
rollback;
