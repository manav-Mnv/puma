-- T28: rotating Mode B check-in code (20s blocks, ~60s grace window),
-- block cancel after check-in, and AD re-approval on material club event edits.

-- ---------------------------------------------------------------------------
-- 1. Mode B rotating code (server clock, zero extra DB writes per scan)
-- ---------------------------------------------------------------------------
create function public.checkin_code_for_slot(p_secret text, p_slot bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(encode(sha256((p_secret || ':' || p_slot::text)::bytea), 'hex'), 16);
$$;

revoke all on function public.checkin_code_for_slot(text, bigint) from public, anon, authenticated;

create or replace function public.get_checkin_code(p_event_id uuid, p_rotate boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  v_slot bigint := floor(extract(epoch from now()) / 20)::bigint;
begin
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  if p_rotate then
    update public.events
    set checkin_code = replace(gen_random_uuid()::text, '-', '')
    where id = p_event_id
    returning checkin_code into v_secret;
  else
    select checkin_code into v_secret from public.events where id = p_event_id;
  end if;
  if v_secret is null then
    return null;
  end if;
  return public.checkin_code_for_slot(v_secret, v_slot);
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
  where event_id = p_event_id and user_id = v_uid and status = 'registered';
  if not found then
    raise exception 'not_registered' using errcode = 'P0002';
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

-- ---------------------------------------------------------------------------
-- 2. Block cancellation once checked in
-- ---------------------------------------------------------------------------
create or replace function public.cancel_registration(p_event_id uuid)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_registration public.registrations;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_registration
  from public.registrations
  where event_id = p_event_id and user_id = v_uid and status = 'registered'
  for update;

  if not found then
    raise exception 'not_registered' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.attendance where registration_id = v_registration.id) then
    raise exception 'already_checked_in' using errcode = '22023';
  end if;

  update public.registrations
  set status = 'cancelled'
  where id = v_registration.id
  returning * into v_registration;

  return v_registration;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Require AD re-approval on title, venue, or time edits to approved club events
-- ---------------------------------------------------------------------------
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
  return v_event;
end;
$$;

create trigger events_reapproval_alert
after update of status on public.events
for each row
when (old.status is distinct from 'pending' and new.status = 'pending')
execute function public.alert_reviewers();

-- Registered students keep seeing their event & ticket while edits await AD re-approval.
create policy "registered students see their events"
  on public.events for select to authenticated
  using (exists (
    select 1 from public.registrations r
    where r.event_id = events.id and r.user_id = (select auth.uid()) and r.status = 'registered'
  ));

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.get_checkin_code(uuid, boolean) from public, anon;
grant execute on function public.get_checkin_code(uuid, boolean) to authenticated;
revoke all on function public.self_check_in(uuid, text) from public, anon;
grant execute on function public.self_check_in(uuid, text) to authenticated;
revoke all on function public.cancel_registration(uuid) from public, anon;
grant execute on function public.cancel_registration(uuid) to authenticated;
revoke all on function public.update_event(uuid, jsonb) from public, anon;
grant execute on function public.update_event(uuid, jsonb) to authenticated;
