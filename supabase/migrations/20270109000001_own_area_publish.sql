-- T68 (ADR-025): a department or institute admin publishes in their own area at once,
-- and only the event's owner names or removes its organisers.
-- No new tables, so no new RLS policies. Existing policies are unchanged.

-- ---------------------------------------------------------------------------
-- 1. Who owns an event: its creator, the club's team for a club event, or a university-wide admin.
--    Being named event_admin gives the organiser's rights, not ownership.
-- ---------------------------------------------------------------------------
create function public.is_event_owner(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
      or exists (
        select 1 from public.events e
        where e.id = p_event_id
          and case when e.club_id is null then e.creator_id = auth.uid()
                   else e.club_id in (select public.my_team_clubs()) end
      );
$$;

-- ---------------------------------------------------------------------------
-- 2. Submitting: an area admin's own event goes live, everything else waits as before
-- ---------------------------------------------------------------------------
create or replace function public.submit_event(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_own_area boolean;
begin
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;
  if v_event.status = 'pending' then
    return v_event;
  end if;
  -- A retry after publishing in the own area gets the live event back.
  if v_event.status = 'published' and exists (
    select 1 from public.change_log l
    where l.target_id = p_event_id and l.action = 'event_published_own_area'
  ) then
    return v_event;
  end if;
  if v_event.status not in ('draft', 'rejected') then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;
  if v_event.club_id is not null
     and (select count(*) from public.club_members where club_id = v_event.club_id and is_team) < 2 then
    raise exception 'club_needs_team' using errcode = '22023';
  end if;
  if v_event.starts_at < now() - interval '1 hour' then
    raise exception 'event_in_past' using errcode = '22023';
  end if;

  -- Not is_scope_admin(): that also matches university-wide admins, who still need approval.
  v_own_area := v_event.club_id is null
    and v_event.creator_id = auth.uid()
    and (coalesce(v_event.department_id in (select public.my_admin_departments()), false)
      or coalesce(v_event.institute_id in (select public.my_admin_institutes()), false));

  -- decided_by and decided_at stay empty, so later edits stay live. The events_log trigger writes the log.
  update public.events
  set status = case when v_own_area then 'published' else 'pending' end::public.event_status,
      is_verified = v_own_area, approved_by_review = v_own_area,
      remarks = null, decided_by = null, decided_at = null
  where id = p_event_id
  returning * into v_event;

  -- The trigger for this only fires on pending -> published.
  if v_own_area then
    perform public.promote_waitlist(p_event_id);
  end if;
  return v_event;
end;
$$;

-- One log row for publishing in the own area, under its own name.
create or replace function public.log_event_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_edit jsonb;
begin
  if tg_op = 'INSERT' then
    perform public.log_change('event_created', new.title, new.id, null, jsonb_build_object('status', new.status));
    return null;
  end if;
  if new.status is distinct from old.status then
    perform public.log_change(
      case when old.status = 'pending' and new.status = 'published' then 'event_approved'
           when old.status in ('draft', 'rejected') and new.status = 'published'
                and new.approved_by_review and new.decided_at is null then 'event_published_own_area'
           else 'event_' || new.status end,
      new.title, new.id, null,
      jsonb_strip_nulls(jsonb_build_object('remarks', case when old.status = 'pending' then new.remarks end)));
  end if;
  v_edit := jsonb_strip_nulls(jsonb_build_object(
    'title', case when new.title <> old.title then jsonb_build_object('from', old.title, 'to', new.title) end,
    'venue', case when new.venue <> old.venue then jsonb_build_object('from', old.venue, 'to', new.venue) end,
    'starts_at', case when new.starts_at <> old.starts_at then jsonb_build_object('from', old.starts_at, 'to', new.starts_at) end,
    'ends_at', case when new.ends_at <> old.ends_at then jsonb_build_object('from', old.ends_at, 'to', new.ends_at) end,
    -- The text can be 5,000 characters long, so only the fact is kept.
    'description', case when new.description <> old.description then true end));
  if v_edit <> '{}'::jsonb then
    perform public.log_change('event_edited', new.title, new.id, null, v_edit);
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Event team: only the owner names, changes or removes an organiser.
--    add_event_helper never overwrites a row, so it needs no change.
-- ---------------------------------------------------------------------------
create or replace function public.set_event_role(p_event_id uuid, p_person text, p_role public.event_role, p_is_team_lead boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_key text := upper(regexp_replace(coalesce(p_person, ''), '\s', '', 'g'));
  v_lead boolean := coalesce(p_is_team_lead, false);
  v_person public.profiles;
  v_old public.event_helpers;
  v_had boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  if p_role is null then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if v_lead and p_role <> 'coordinator' then
    raise exception 'team_lead_not_coordinator' using errcode = '22023';
  end if;
  if p_role = 'event_admin' and not public.is_event_owner(p_event_id) then
    raise exception 'not_event_owner' using errcode = '42501';
  end if;

  -- Lock the event row so concurrent adds cannot exceed the helper limit.
  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception 'event_not_open' using errcode = '22023';
  end if;

  select * into v_person from public.profiles
  where v_key <> '' and onboarded_at is not null
    and (student_id = v_key or upper(staff_mis_id) = v_key or upper(parul_email) = v_key)
  order by student_id = v_key desc nulls last
  limit 1;
  if not found then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  -- Anyone can type an unused student ID, so an organiser must be staff or verified (ADR-022).
  if p_role = 'event_admin' and public.is_unverified_outsider(v_person.id) then
    raise exception 'person_not_verified' using errcode = '22023';
  end if;

  select * into v_old from public.event_helpers where event_id = p_event_id and user_id = v_person.id;
  v_had := found;
  if v_had and v_old.role = 'event_admin' and not public.is_event_owner(p_event_id) then
    raise exception 'not_event_owner' using errcode = '42501';
  end if;

  if p_role <> 'event_admin' and (
    select count(*) from public.event_helpers
    where event_id = p_event_id and role <> 'event_admin' and user_id <> v_person.id
  ) >= v_event.helper_limit then
    raise exception 'helper_limit_reached' using errcode = '22023';
  end if;

  insert into public.event_helpers (event_id, user_id, added_by, role, is_team_lead)
  values (p_event_id, v_person.id, v_uid, p_role, v_lead)
  on conflict (event_id, user_id) do update
    set role = excluded.role, is_team_lead = excluded.is_team_lead;

  if not v_had then
    perform public.notify(v_person.id, 'helper_added', 'You’re on an event team', v_event.title, '/event/' || p_event_id);
  end if;

  return jsonb_build_object(
    'user_id', v_person.id,
    'full_name', v_person.full_name,
    'id_ending', right(coalesce(v_person.student_id, v_person.staff_mis_id), 4),
    'role', p_role,
    'is_team_lead', v_lead,
    'already', v_had and v_old.role = p_role and v_old.is_team_lead = v_lead
  );
end;
$$;

create or replace function public.remove_event_helper(p_event_id uuid, p_user_id uuid)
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

  -- An organiser may leave, but not remove another organiser.
  if p_user_id is distinct from auth.uid()
     and exists (
       select 1 from public.event_helpers
       where event_id = p_event_id and user_id = p_user_id and role = 'event_admin'
     )
     and not public.is_event_owner(p_event_id) then
    raise exception 'not_event_owner' using errcode = '42501';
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
-- 4. Grants
-- ---------------------------------------------------------------------------
revoke all on function public.is_event_owner(uuid) from public, anon, authenticated;
revoke all on function public.log_event_change() from public, anon, authenticated;
revoke all on function public.submit_event(uuid) from public, anon;
grant execute on function public.submit_event(uuid) to authenticated;
revoke all on function public.set_event_role(uuid, text, public.event_role, boolean) from public, anon;
grant execute on function public.set_event_role(uuid, text, public.event_role, boolean) to authenticated;
revoke all on function public.remove_event_helper(uuid, uuid) from public, anon;
grant execute on function public.remove_event_helper(uuid, uuid) to authenticated;
