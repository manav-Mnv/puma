-- T29 — Check-in helpers (event-scoped door scanners).
-- Rules:
--   - Host adds a helper by student ID. At most 10 helpers per event.
--   - Access ends when check-in closes (2 hours after the event ends).
--   - Helpers can scan tickets and see the checked-in count for THEIR event only.
--   - Helpers CANNOT see/download the roster, edit/complete/cancel the event,
--     show the projector code, or scan for another event.
--   - public.is_event_organizer() is NOT modified.

-- ---------------------------------------------------------------------------
-- 1. Table: event_helpers
-- ---------------------------------------------------------------------------
create table public.event_helpers (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index event_helpers_user_id_idx on public.event_helpers (user_id);
create index event_helpers_added_by_idx on public.event_helpers (added_by);

-- ---------------------------------------------------------------------------
-- 2. Change log trigger (matches T24 club_members_team convention)
-- ---------------------------------------------------------------------------
create function public.log_event_helper_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid := case when tg_op = 'DELETE' then old.event_id else new.event_id end;
  v_user_id uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
  v_title text := (select title from public.events where id = v_event_id);
begin
  perform public.log_change(
    case when tg_op = 'INSERT' then 'helper_added' else 'helper_removed' end,
    v_title,
    v_event_id,
    v_user_id
  );
  return null;
end;
$$;

create trigger event_helpers_log
after insert or delete on public.event_helpers
for each row execute function public.log_event_helper_change();

-- ---------------------------------------------------------------------------
-- 3. Permission helper: can_check_in(event)
--    True for the organizer (host/club team/admin) OR for a listed helper
--    while check-in is open (2h before start through 2h after end).
-- ---------------------------------------------------------------------------
create function public.can_check_in(p_event_id uuid)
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
          and e.status in ('published', 'completed')
          and now() >= e.starts_at - interval '2 hours'
          and now() <= e.ends_at + interval '2 hours'
      );
$$;

-- ---------------------------------------------------------------------------
-- 4. Update check_in_by_ticket and event_checked_in_count to use can_check_in.
--    is_event_organizer is untouched.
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
  if not public.can_check_in(p_event_id) then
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

create or replace function public.event_checked_in_count(p_event_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_check_in(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  return (
    select count(*)::int from public.attendance a
    join public.registrations r on r.id = a.registration_id
    where r.event_id = p_event_id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Host RPCs: list, add (by student ID, max 10), remove helpers
-- ---------------------------------------------------------------------------
create function public.event_helpers_list(p_event_id uuid)
returns table (
  user_id uuid,
  full_name text,
  id_ending text,
  added_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, right(coalesce(p.student_id, p.staff_mis_id), 4), h.created_at
    from public.event_helpers h
    join public.profiles p on p.id = h.user_id
    where h.event_id = p_event_id
    order by h.created_at, p.full_name nulls last;
end;
$$;

create function public.add_event_helper(p_event_id uuid, p_student_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_lookup text := upper(regexp_replace(coalesce(p_student_id, ''), '\s', '', 'g'));
  v_helper public.profiles;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  if v_lookup = '' then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;

  -- Lock the event row so concurrent adds cannot exceed 10 helpers.
  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception 'event_not_open' using errcode = '22023';
  end if;

  select * into v_helper
  from public.profiles
  where onboarded_at is not null
    and upper(coalesce(student_id, '')) = v_lookup
  limit 1;
  if not found then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;

  -- Idempotent if already added.
  if exists (select 1 from public.event_helpers where event_id = p_event_id and user_id = v_helper.id) then
    return jsonb_build_object(
      'user_id', v_helper.id,
      'full_name', v_helper.full_name,
      'id_ending', right(v_helper.student_id, 4),
      'already', true
    );
  end if;

  select count(*)::int into v_count from public.event_helpers where event_id = p_event_id;
  if v_count >= 10 then
    raise exception 'helper_limit_reached' using errcode = '22023';
  end if;

  insert into public.event_helpers (event_id, user_id, added_by)
  values (p_event_id, v_helper.id, v_uid);

  perform public.notify(
    v_helper.id,
    'helper_added',
    'You’re a check-in helper',
    'You can scan tickets for ' || v_event.title || '.',
    '/event/' || p_event_id
  );

  return jsonb_build_object(
    'user_id', v_helper.id,
    'full_name', v_helper.full_name,
    'id_ending', right(v_helper.student_id, 4),
    'already', false
  );
end;
$$;

create function public.remove_event_helper(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_deleted integer;
begin
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    return;
  end if;

  delete from public.event_helpers
  where event_id = p_event_id and user_id = p_user_id;
  get diagnostics v_deleted = row_count;

  if v_deleted > 0 then
    perform public.notify(
      p_user_id,
      'helper_removed',
      'You’re no longer a helper',
      'Your scanner access for ' || v_event.title || ' ended.',
      '/event/' || p_event_id
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Grants & RLS
-- ---------------------------------------------------------------------------
alter table public.event_helpers enable row level security;

revoke all on public.event_helpers from anon, authenticated;
grant select on public.event_helpers to authenticated;
grant all on public.event_helpers to service_role;

create policy "helpers see their own rows and organizers see their event helpers"
  on public.event_helpers for select to authenticated
  using (user_id = (select auth.uid()) or public.is_event_organizer(event_id));

create policy "helpers see their assigned events"
  on public.events for select to authenticated
  using (exists (
    select 1 from public.event_helpers h
    where h.event_id = events.id and h.user_id = (select auth.uid())
  ));

revoke all on function public.log_event_helper_change() from public, anon, authenticated;

revoke all on function public.can_check_in(uuid) from public, anon;
grant execute on function public.can_check_in(uuid) to authenticated;

revoke all on function public.event_helpers_list(uuid) from public, anon;
grant execute on function public.event_helpers_list(uuid) to authenticated;

revoke all on function public.add_event_helper(uuid, text) from public, anon;
grant execute on function public.add_event_helper(uuid, text) to authenticated;

revoke all on function public.remove_event_helper(uuid, uuid) from public, anon;
grant execute on function public.remove_event_helper(uuid, uuid) to authenticated;

revoke all on function public.check_in_by_ticket(uuid, text) from public, anon;
grant execute on function public.check_in_by_ticket(uuid, text) to authenticated;

revoke all on function public.event_checked_in_count(uuid) from public, anon;
grant execute on function public.event_checked_in_count(uuid) to authenticated;
