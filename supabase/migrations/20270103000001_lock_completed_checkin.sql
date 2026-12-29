-- #93 (P1): Lock attendance once an organizer marks an event completed.
-- Organizers can still mark an event complete once starts_at passes, and the
-- moment status becomes 'completed', door scanning, helpers, and self check-in reject new scans.

create or replace function public.can_check_in(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_event_organizer(p_event_id)
      or exists (
        select 1
        from public.event_helpers h
        join public.events e on e.id = h.event_id
        where h.event_id = p_event_id
          and h.user_id = auth.uid()
          and e.status = 'published'
          and now() >= e.starts_at - interval '2 hours'
          and now() <= e.ends_at + interval '2 hours'
      );
$$;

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
  if not public.can_check_in(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;

  select * into v_event from public.events where id = p_event_id;
  if not found then
    raise exception 'event_not_open' using errcode = '22023';
  end if;
  if v_event.status = 'completed' then
    raise exception 'event_ended' using errcode = '22023';
  end if;
  if v_event.status <> 'published'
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

  if v_event.status = 'completed' then
    raise exception 'event_ended' using errcode = '22023';
  end if;
  if v_event.status <> 'published'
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

revoke all on function public.can_check_in(uuid) from public, anon;
grant execute on function public.can_check_in(uuid) to authenticated;

revoke all on function public.check_in_by_ticket(uuid, text) from public, anon;
grant execute on function public.check_in_by_ticket(uuid, text) to authenticated;

revoke all on function public.self_check_in(uuid, text) from public, anon;
grant execute on function public.self_check_in(uuid, text) to authenticated;
