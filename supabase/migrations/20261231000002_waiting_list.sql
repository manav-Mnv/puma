-- T31 — Seat limit and FIFO waiting list.
-- Rules:
--   1. events.seat_limit is NULL (unlimited) or > 0.
--   2. When full, register_for_event puts the student on the waiting list (status = 'waiting',
--      waiting_since = now()). Locking the event row FOR UPDATE prevents overselling under concurrency.
--   3. When a registered student cancels or the host raises seat_limit (before the event starts),
--      the oldest waiting student(s) are promoted automatically and notified via public.notify.
--   4. Waiting students cannot check in (on_waiting_list error in both Mode A and Mode B).

-- ---------------------------------------------------------------------------
-- 1. Schema changes
-- ---------------------------------------------------------------------------
alter table public.events
  add column seat_limit integer check (seat_limit is null or seat_limit > 0);

create sequence public.registrations_waiting_seq;

alter table public.registrations
  add column waiting_since timestamptz,
  add column waiting_seq bigint;

create index registrations_waiting_idx
  on public.registrations (event_id, waiting_seq, waiting_since, created_at, id)
  where status = 'waiting';

-- ---------------------------------------------------------------------------
-- 2. Aggregate & queue position helpers
-- ---------------------------------------------------------------------------
create function public.event_waiting_count(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.registrations
  where event_id = p_event_id and status = 'waiting';
$$;

-- Returns the signed-in student's 1-based place in the waiting line, or NULL if not waiting.
create function public.waiting_position(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select pos::int
  from (
    select user_id,
           row_number() over (order by waiting_seq nulls last, coalesce(waiting_since, created_at), created_at, id) as pos
    from public.registrations
    where event_id = p_event_id and status = 'waiting'
  ) q
  where q.user_id = auth.uid();
$$;

-- Include seat_limit and waiting_count in the public event_feed view (append to preserve column order).
create or replace view public.event_feed
with (security_invoker = true)
as
select
  e.id, e.title, e.description, e.venue, e.starts_at, e.ends_at, e.department_id,
  e.creator_id, e.creator_role, e.organizer_name, e.status, e.is_verified, e.cover_url,
  e.created_at, public.event_registered_count(e.id) as registered_count,
  e.club_id, e.remarks, e.seat_limit, public.event_waiting_count(e.id) as waiting_count
from public.events e;

-- ---------------------------------------------------------------------------
-- 3. Notifications trigger update (distinguish waitlist join vs promotion)
-- ---------------------------------------------------------------------------
create or replace function public.notify_on_registration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  select title into v_title from public.events where id = new.event_id;
  if new.status = 'registered' and tg_op = 'UPDATE' and old.status = 'waiting' then
    perform public.notify(new.user_id, 'waitlist_promoted', 'A seat opened up!',
      'You got a spot for ' || v_title || '. Your ticket is in Tickets.',
      '/tickets', true);
  elsif new.status = 'registered' and (tg_op = 'INSERT' or old.status <> 'registered') then
    perform public.notify(new.user_id, 'registered', 'You’re in!',
      'Your ticket for ' || v_title || ' is in Tickets.',
      '/tickets');
  elsif new.status = 'waiting' and (tg_op = 'INSERT' or old.status <> 'waiting') then
    perform public.notify(new.user_id, 'waitlist_joined', 'You’re on the waiting list',
      'We’ll let you know if a seat opens up for ' || v_title || '.',
      '/event/' || new.event_id);
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Internal helper: promote oldest waiting student(s) while seats are free.
--    Caller must hold FOR UPDATE lock on the event row.
-- ---------------------------------------------------------------------------
create function public.promote_waitlist(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_registered integer;
  v_next_id uuid;
  v_promoted integer := 0;
begin
  select * into v_event from public.events where id = p_event_id;
  if not found or v_event.status <> 'published' or v_event.starts_at <= now() then
    return 0;
  end if;

  loop
    select count(*)::int into v_registered
    from public.registrations
    where event_id = p_event_id and status = 'registered';

    exit when v_event.seat_limit is not null and v_registered >= v_event.seat_limit;

    select id into v_next_id
    from public.registrations
    where event_id = p_event_id and status = 'waiting'
    order by waiting_seq nulls last, coalesce(waiting_since, created_at), created_at, id
    limit 1
    for update;

    exit when v_next_id is null;

    update public.registrations
    set status = 'registered', waiting_since = null, waiting_seq = null
    where id = v_next_id;

    v_promoted := v_promoted + 1;
  end loop;

  return v_promoted;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Event creation & update with seat_limit
-- ---------------------------------------------------------------------------
create or replace function public.create_event(p jsonb)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.app_role := public.my_role();
  v_club_id uuid := nullif(p ->> 'club_id', '')::uuid;
  v_club public.clubs;
  v_direct boolean := v_club_id is null;
  v_seat_limit integer := nullif(trim(coalesce(p ->> 'seat_limit', '')), '')::integer;
  v_event public.events;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_club_id is not null then
    if v_club_id not in (select public.my_team_clubs()) then
      raise exception 'not_club_team' using errcode = '42501';
    end if;
    if (select count(*) from public.club_members where club_id = v_club_id and is_team) < 2 then
      raise exception 'club_needs_team' using errcode = '22023';
    end if;
    select * into v_club from public.clubs where id = v_club_id;
  elsif v_role is null or v_role not in ('faculty', 'ad', 'admin', 'super_admin') then
    raise exception 'not_allowed_to_create_events' using errcode = '42501';
  end if;
  if (p ->> 'starts_at')::timestamptz < now() - interval '1 hour' then
    raise exception 'event_in_past' using errcode = '22023';
  end if;
  if v_seat_limit is not null and v_seat_limit <= 0 then
    raise exception 'invalid_seat_limit' using errcode = '22023';
  end if;

  begin
    insert into public.events (title, description, venue, starts_at, ends_at, department_id, club_id,
                               creator_id, creator_role, organizer_name, status, is_verified, seat_limit)
    values (
      trim(p ->> 'title'),
      coalesce(trim(p ->> 'description'), ''),
      trim(p ->> 'venue'),
      (p ->> 'starts_at')::timestamptz,
      (p ->> 'ends_at')::timestamptz,
      case when v_direct then (p ->> 'department_id')::smallint else v_club.department_id end,
      v_club_id,
      v_uid, v_role,
      coalesce(v_club.name, (select full_name from public.profiles where id = v_uid), ''),
      case when v_direct then 'published' else 'pending' end::public.event_status,
      v_direct,
      v_seat_limit
    )
    returning * into v_event;
  exception
    when check_violation or not_null_violation then
      raise exception 'invalid_event' using errcode = '22023';
  end;

  return v_event;
end;
$$;

create or replace function public.update_event(p_event_id uuid, p jsonb)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_title text := trim(p ->> 'title');
  v_description text := coalesce(trim(p ->> 'description'), '');
  v_venue text := trim(p ->> 'venue');
  v_starts_at timestamptz := (p ->> 'starts_at')::timestamptz;
  v_ends_at timestamptz := (p ->> 'ends_at')::timestamptz;
  v_seat_limit integer;
  v_registered integer;
  v_reapprove boolean;
begin
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status in ('completed', 'cancelled') then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;
  if v_starts_at < now() - interval '1 hour' then
    raise exception 'event_in_past' using errcode = '22023';
  end if;

  if p ? 'seat_limit' then
    v_seat_limit := nullif(trim(coalesce(p ->> 'seat_limit', '')), '')::integer;
  else
    v_seat_limit := v_event.seat_limit;
  end if;

  if v_seat_limit is not null then
    if v_seat_limit <= 0 then
      raise exception 'invalid_seat_limit' using errcode = '22023';
    end if;
    select count(*)::int into v_registered
    from public.registrations
    where event_id = p_event_id and status = 'registered';
    if v_seat_limit < v_registered then
      raise exception 'seat_limit_below_registered' using errcode = '22023';
    end if;
  end if;

  v_reapprove := v_event.club_id is not null
    and v_event.status = 'published'
    and (
      v_title is distinct from v_event.title
      or v_venue is distinct from v_event.venue
      or v_starts_at is distinct from v_event.starts_at
      or v_ends_at is distinct from v_event.ends_at
    );

  begin
    update public.events
    set title = v_title,
        description = v_description,
        venue = v_venue,
        starts_at = v_starts_at,
        ends_at = v_ends_at,
        seat_limit = v_seat_limit,
        status = case when v_reapprove then 'pending'::public.event_status else status end,
        is_verified = case when v_reapprove then false else is_verified end,
        remarks = case when v_reapprove then null else remarks end,
        decided_by = case when v_reapprove then null else decided_by end,
        decided_at = case when v_reapprove then null else decided_at end
    where id = p_event_id
    returning * into v_event;
  exception
    when check_violation or not_null_violation then
      raise exception 'invalid_event' using errcode = '22023';
  end;

  -- If the host raised (or removed) the seat limit, promote waiting students automatically.
  if v_event.seat_limit is null or v_event.seat_limit > coalesce(
       (select count(*)::int from public.registrations where event_id = p_event_id and status = 'registered'), 0
     ) then
    perform public.promote_waitlist(p_event_id);
  end if;

  return v_event;
end;
$$;

create function public.promote_waitlist_on_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.promote_waitlist(new.id);
  return null;
end;
$$;

create trigger events_republished_promote_waitlist
after update of status on public.events
for each row
when (old.status = 'pending' and new.status = 'published')
execute function public.promote_waitlist_on_publish();

-- ---------------------------------------------------------------------------
-- 6. Register & cancel with FOR UPDATE lock and automatic promotion
-- ---------------------------------------------------------------------------
create or replace function public.register_for_event(p_event_id uuid)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_event public.events;
  v_existing public.registrations;
  v_registered integer;
  v_target public.registration_status;
  v_registration public.registrations;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if not found or v_profile.onboarded_at is null then
    raise exception 'profile_incomplete' using errcode = '42501';
  end if;
  if not v_profile.is_staff and (
    v_profile.course is null
    or v_profile.year is null
    or v_profile.semester is null
    or v_profile.phone is null
    or v_profile.residence is null
  ) then
    raise exception 'registration_details_missing' using errcode = '42501';
  end if;

  -- Lock the event row so concurrent requests cannot claim the same last seat.
  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status <> 'published' then
    raise exception 'event_not_open' using errcode = '22023';
  end if;
  if v_event.ends_at <= now() then
    raise exception 'event_ended' using errcode = '22023';
  end if;

  -- Idempotent: pressing twice returns the existing registration/waitlist spot.
  select * into v_existing from public.registrations
  where event_id = p_event_id and user_id = v_uid;
  if found and v_existing.status in ('registered', 'waiting') then
    return v_existing;
  end if;

  select count(*)::int into v_registered
  from public.registrations
  where event_id = p_event_id and status = 'registered';

  if v_event.seat_limit is not null and v_registered >= v_event.seat_limit then
    v_target := 'waiting';
  else
    v_target := 'registered';
  end if;

  insert into public.registrations (event_id, user_id, status, waiting_since, waiting_seq)
  values (
    p_event_id,
    v_uid,
    v_target,
    case when v_target = 'waiting' then now() else null end,
    case when v_target = 'waiting' then nextval('public.registrations_waiting_seq') else null end
  )
  on conflict (event_id, user_id) do update
    set status = excluded.status,
        waiting_since = excluded.waiting_since,
        waiting_seq = excluded.waiting_seq
    where public.registrations.status = 'cancelled'
  returning * into v_registration;

  if v_registration.id is null then
    select * into v_registration from public.registrations
    where event_id = p_event_id and user_id = v_uid;
  end if;

  return v_registration;
end;
$$;

create or replace function public.cancel_registration(p_event_id uuid)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_existing public.registrations;
  v_registration public.registrations;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception 'not_registered' using errcode = 'P0002';
  end if;

  select * into v_existing from public.registrations
  where event_id = p_event_id and user_id = v_uid and status in ('registered', 'waiting')
  for update;
  if not found then
    raise exception 'not_registered' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.attendance where registration_id = v_existing.id) then
    raise exception 'already_checked_in' using errcode = '22023';
  end if;

  update public.registrations
  set status = 'cancelled', waiting_since = null, waiting_seq = null
  where id = v_existing.id
  returning * into v_registration;

  -- Only a freed registered seat promotes the next person in line.
  if v_existing.status = 'registered' then
    perform public.promote_waitlist(p_event_id);
  end if;

  return v_registration;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Check-in: reject waiting students with clear error 'on_waiting_list'
-- ---------------------------------------------------------------------------
create or replace function public.check_in_by_ticket(p_event_id uuid, p_ticket_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_registration public.registrations;
  v_profile public.profiles;
  v_attendance_id uuid;
  v_code text := lower(regexp_replace(coalesce(p_ticket_code, ''), '^edge:ticket:', '', 'i'));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;

  select * into v_event from public.events where id = p_event_id;
  if not found then
    raise exception 'event_not_open' using errcode = '22023';
  end if;
  if v_event.status not in ('published', 'completed')
     or now() < v_event.starts_at - interval '2 hours'
     or now() > v_event.ends_at + interval '2 hours' then
    raise exception 'checkin_closed' using errcode = '22023';
  end if;

  select * into v_registration from public.registrations where ticket_code = v_code;
  if not found then
    raise exception 'ticket_not_found' using errcode = 'P0002';
  end if;
  if v_registration.event_id <> p_event_id then
    raise exception 'wrong_event' using errcode = '22023';
  end if;
  if v_registration.status = 'waiting' then
    raise exception 'on_waiting_list' using errcode = '22023';
  end if;
  if v_registration.status <> 'registered' then
    raise exception 'registration_cancelled' using errcode = '22023';
  end if;

  insert into public.attendance (registration_id, mode, scanned_by)
  values (v_registration.id, 'scan', v_uid)
  on conflict (registration_id) do nothing
  returning id into v_attendance_id;

  select * into v_profile from public.profiles where id = v_registration.user_id;

  return jsonb_build_object(
    'status', case when v_attendance_id is null then 'already' else 'ok' end,
    'full_name', v_profile.full_name,
    'student_id', v_profile.student_id,
    'verification_status', v_profile.verification_status,
    'avatar_url', v_profile.avatar_url
  );
end;
$$;

create or replace function public.self_check_in(p_event_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := lower(trim(coalesce(p_code, '')));
  v_event public.events;
  v_registration public.registrations;
  v_attendance_id uuid;
  v_slot bigint := floor(extract(epoch from now()) / 20)::bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_event from public.events where id = p_event_id;
  if not found then
    raise exception 'invalid_checkin_code' using errcode = '22023';
  end if;

  if v_code not in (
    public.checkin_code_for_slot(v_event.checkin_code, v_slot),
    public.checkin_code_for_slot(v_event.checkin_code, v_slot - 1),
    public.checkin_code_for_slot(v_event.checkin_code, v_slot - 2)
  ) then
    if exists (
      select 1 from generate_series(3, 180) s
      where v_code = public.checkin_code_for_slot(v_event.checkin_code, v_slot - s)
    ) then
      raise exception 'checkin_code_expired' using errcode = '22023';
    end if;
    raise exception 'invalid_checkin_code' using errcode = '22023';
  end if;

  if v_event.status not in ('published', 'completed')
     or now() < v_event.starts_at - interval '2 hours'
     or now() > v_event.ends_at + interval '2 hours' then
    raise exception 'checkin_closed' using errcode = '22023';
  end if;

  select * into v_registration from public.registrations
  where event_id = p_event_id and user_id = v_uid;
  if not found then
    raise exception 'not_registered' using errcode = 'P0002';
  end if;
  if v_registration.status = 'waiting' then
    raise exception 'on_waiting_list' using errcode = '22023';
  end if;
  if v_registration.status <> 'registered' then
    raise exception 'registration_cancelled' using errcode = '22023';
  end if;

  insert into public.attendance (registration_id, mode)
  values (v_registration.id, 'self')
  on conflict (registration_id) do nothing
  returning id into v_attendance_id;

  return jsonb_build_object(
    'status', case when v_attendance_id is null then 'already' else 'ok' end,
    'event_title', v_event.title
  );
end;
$$;

-- Waiting students also keep seeing their event while edited club events await AD approval.
drop policy if exists "registered students see their events" on public.events;
create policy "registered students see their events"
  on public.events for select to authenticated
  using (exists (
    select 1 from public.registrations r
    where r.event_id = events.id and r.user_id = (select auth.uid()) and r.status in ('registered', 'waiting')
  ));

-- ---------------------------------------------------------------------------
-- 8. Grants & Revokes
-- ---------------------------------------------------------------------------
revoke all on sequence public.registrations_waiting_seq from public, anon, authenticated;
grant select (seat_limit) on public.events to anon, authenticated;
grant select on public.event_feed to anon, authenticated;

revoke all on function public.event_waiting_count(uuid) from public;
grant execute on function public.event_waiting_count(uuid) to anon, authenticated;

revoke all on function public.waiting_position(uuid) from public, anon;
grant execute on function public.waiting_position(uuid) to authenticated;

revoke all on function public.promote_waitlist(uuid) from public, anon, authenticated;
revoke all on function public.promote_waitlist_on_publish() from public, anon, authenticated;
revoke all on function public.notify_on_registration() from public, anon, authenticated;

revoke all on function public.create_event(jsonb) from public, anon;
grant execute on function public.create_event(jsonb) to authenticated;
revoke all on function public.update_event(uuid, jsonb) from public, anon;
grant execute on function public.update_event(uuid, jsonb) to authenticated;
revoke all on function public.register_for_event(uuid) from public, anon;
grant execute on function public.register_for_event(uuid) to authenticated;
revoke all on function public.cancel_registration(uuid) from public, anon;
grant execute on function public.cancel_registration(uuid) to authenticated;
revoke all on function public.check_in_by_ticket(uuid, text) from public, anon;
grant execute on function public.check_in_by_ticket(uuid, text) to authenticated;
revoke all on function public.self_check_in(uuid, text) from public, anon;
grant execute on function public.self_check_in(uuid, text) to authenticated;
