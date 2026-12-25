-- T21: hardening from the December 2026 system audit (docs/12_RESEARCH_AND_AUDIT.md).
-- No new tables or client-facing functions, so no new grants or policies are needed;
-- the new trigger functions are revoked from every client role below.

-- ---------------------------------------------------------------------------
-- 1. Foreign keys without an index: every delete or join on the parent row had
--    to read the whole child table.
-- ---------------------------------------------------------------------------
create index if not exists events_department_idx on public.events (department_id);
create index if not exists events_club_idx on public.events (club_id);
create index if not exists events_decided_by_idx on public.events (decided_by);
create index if not exists events_completed_by_idx on public.events (completed_by);
create index if not exists clubs_department_idx on public.clubs (department_id);
create index if not exists clubs_lead_idx on public.clubs (lead_id);
create index if not exists clubs_advisor_idx on public.clubs (advisor_id);
create index if not exists clubs_decided_by_idx on public.clubs (decided_by);
create index if not exists club_members_user_idx on public.club_members (user_id);
create index if not exists attendance_scanned_by_idx on public.attendance (scanned_by);

-- register_push_token looks for the phone in everyone's tokens each time the app opens.
create index if not exists profiles_push_tokens_idx on public.profiles using gin (push_tokens);

-- ---------------------------------------------------------------------------
-- 2. Push in batches. One inbox row used to mean one HTTP request, so cancelling
--    a 1,000-person event made 1,000 requests. Expo accepts 100 messages in each.
--    Notifications are now written in one statement, and pushed once per statement.
-- ---------------------------------------------------------------------------
drop trigger notifications_push on public.notifications;

create or replace function public.push_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch jsonb;
begin
  for v_batch in
    select jsonb_agg(m.message)
    from (
      select jsonb_build_object(
               'to', t.token,
               'title', n.title,
               'body', n.body,
               'sound', 'default',
               'priority', case when n.critical then 'high' else 'default' end,
               'channelId', 'default',
               'data', jsonb_build_object('link', n.link, 'kind', n.kind)
             ) as message,
             (row_number() over () - 1) / 100 as batch
      from new_rows n
      join public.profiles p on p.id = n.user_id
      cross join lateral jsonb_array_elements_text(p.push_tokens) as t(token)
    ) m
    group by m.batch
  loop
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := v_batch,
      headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
    );
  end loop;
  return null;
exception when others then
  -- A failed push never blocks the in-app notification.
  raise warning 'push send skipped: %', sqlerrm;
  return null;
end;
$$;

create trigger notifications_push after insert on public.notifications
referencing new table as new_rows
for each statement execute function public.push_notification();

create or replace function public.notify_on_event_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending' and new.status in ('published', 'rejected') then
    perform public.notify(new.creator_id, 'decision',
      case when new.status = 'published' then 'Event approved' else 'Event not approved' end,
      new.title || coalesce(': ' || new.remarks, ''), '/event/' || new.id);
  end if;
  if new.status = 'cancelled' and old.status <> 'cancelled'
     or new.starts_at <> old.starts_at or new.venue <> old.venue then
    insert into public.notifications (user_id, kind, title, body, link, critical)
    select r.user_id, 'event_changed',
      case when new.status = 'cancelled' then 'Event cancelled' else 'Event updated' end,
      new.title || ' · ' || new.venue, '/event/' || new.id, true
    from public.registrations r where r.event_id = new.id and r.status = 'registered';
  end if;
  return new;
end;
$$;

-- Certificates are issued in one insert per event, so notify once for all of them.
drop trigger certificates_notify on public.certificates;

create or replace function public.notify_on_certificate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, kind, title, body, link)
  select r.user_id, 'certificate', 'Certificate ready',
    'Your certificate for ' || (c.snapshot ->> 'event_title') || ' is ready.', '/certificates/' || c.serial
  from new_rows c
  join public.attendance a on a.id = c.attendance_id
  join public.registrations r on r.id = a.registration_id;
  return null;
end;
$$;

create trigger certificates_notify after insert on public.certificates
referencing new table as new_rows
for each statement execute function public.notify_on_certificate();

create or replace function public.send_event_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int := 0;
  v_event record;
begin
  for v_event in
    update public.events set reminded_at = now()
    where status = 'published' and reminded_at is null
      and starts_at between now() and now() + interval '2 hours'
    returning id, title, venue, starts_at
  loop
    insert into public.notifications (user_id, kind, title, body, link)
    select r.user_id, 'reminder', 'Starting soon: ' || v_event.title,
      to_char(v_event.starts_at at time zone 'Asia/Kolkata', 'HH24:MI') || ' IST · ' || v_event.venue,
      '/event/' || v_event.id
    from public.registrations r where r.event_id = v_event.id and r.status = 'registered';
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. The inbox grew for ever, and the free database is 500 MB. Keep 90 days.
-- ---------------------------------------------------------------------------
create function public.purge_old_notifications()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.notifications where created_at < now() - interval '90 days' returning 1
  )
  select count(*)::int from gone;
$$;

do $$
begin
  perform cron.schedule('edge-purge-notifications', '30 20 * * *', 'select public.purge_old_notifications()');
exception when others then
  raise notice 'pg_cron not available: purge not scheduled (%).', sqlerrm;
end;
$$;

revoke all on function public.push_notification() from public, anon, authenticated;
revoke all on function public.notify_on_event_change() from public, anon, authenticated;
revoke all on function public.notify_on_certificate() from public, anon, authenticated;
revoke all on function public.send_event_reminders() from public, anon, authenticated;
revoke all on function public.purge_old_notifications() from public, anon, authenticated;
