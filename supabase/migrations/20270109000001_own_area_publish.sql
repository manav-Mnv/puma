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
-- 4. When the creator is no longer admin of the area, the event follows the rule for
--    approved events: a new name, place or time goes back for approval, whoever changes it.
-- ---------------------------------------------------------------------------
-- The log row marks these events. approved_by_review does not: older live events have it too.
create function public.own_area_ended(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event_id and e.status = 'published' and e.decided_at is null
      and exists (
        select 1 from public.change_log l
        where l.target_id = e.id and l.action = 'event_published_own_area'
      )
      and not exists (
        select 1 from public.admin_scopes s
        left join public.departments d on d.id = e.department_id
        where s.user_id = e.creator_id
          and (s.department_id = e.department_id or s.institute_id in (e.institute_id, d.institute_id))
      )
  );
$$;

-- Same as before, except for own_area_ended.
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
  if v_starts_at is distinct from v_event.starts_at and v_starts_at < now() - interval '1 hour' then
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

  v_reapprove := (v_event.club_id is not null or v_event.decided_at is not null or public.own_area_ended(p_event_id))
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

-- Same as before, except for own_area_ended.
create or replace function public.set_event_days(p_event_id uuid, p_days jsonb)
returns setof public.event_days
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_count integer;
  v_first timestamptz;
  v_last timestamptz;
  v_changed boolean;
  v_reapprove boolean;
begin
  -- Organisers edit days. The approver may also edit them once an approved event has started.
  if not (coalesce(public.is_event_organizer(p_event_id), false) or exists (
    select 1 from public.events e
    where e.id = p_event_id and e.status = 'published' and e.starts_at <= now()
      and (e.club_id is not null or e.decided_at is not null or public.own_area_ended(e.id)) and public.can_review_event(e.id)
  )) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status in ('completed', 'cancelled') then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;

  if p_days is null or jsonb_typeof(p_days) <> 'array' then
    raise exception 'invalid_days' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_days);
  if v_count not between 1 and 31 then
    raise exception 'invalid_days' using errcode = '22023';
  end if;

  begin
    -- In order, no overlap, one day per calendar date in India.
    if exists (
      select 1 from (
        select length(trim(coalesce(x.d ->> 'label', ''))) as label_length,
               (x.d ->> 'starts_at')::timestamptz as s,
               (x.d ->> 'ends_at')::timestamptz as e,
               lag((x.d ->> 'starts_at')::timestamptz) over (order by x.n) as prev_s,
               lag((x.d ->> 'ends_at')::timestamptz) over (order by x.n) as prev_e
        from jsonb_array_elements(p_days) with ordinality as x(d, n)
      ) q
      where q.s is null or q.e is null or q.e <= q.s or q.label_length > 60
        or q.s < q.prev_e
        or (q.s at time zone 'Asia/Kolkata')::date = (q.prev_s at time zone 'Asia/Kolkata')::date
    ) then
      raise exception 'invalid_days' using errcode = '22023';
    end if;
  exception
    when data_exception then
      raise exception 'invalid_days' using errcode = '22023';
  end;

  if exists (
    select 1 from public.attendance_days ad
    join public.event_days d on d.id = ad.event_day_id
    where d.event_id = p_event_id and d.day_no > v_count
  ) then
    raise exception 'day_has_checkins' using errcode = '22023';
  end if;

  select min((x.d ->> 'starts_at')::timestamptz), max((x.d ->> 'ends_at')::timestamptz)
  into v_first, v_last
  from jsonb_array_elements(p_days) as x(d);
  if v_first is distinct from v_event.starts_at and v_first < now() - interval '5 minutes' then
    raise exception 'event_in_past' using errcode = '22023';
  end if;

  -- Did any time change? A new label alone needs no second approval.
  v_changed := v_count <> (select count(*) from public.event_days where event_id = p_event_id)
    or exists (
      select 1 from jsonb_array_elements(p_days) with ordinality as x(d, n)
      left join public.event_days d on d.event_id = p_event_id and d.day_no = x.n
      where d.starts_at is distinct from (x.d ->> 'starts_at')::timestamptz
         or d.ends_at is distinct from (x.d ->> 'ends_at')::timestamptz
    );

  -- Once an approved event has started it cannot go back to review without closing check-in,
  -- so only its approver may add days, end later or move a day that has begun.
  if v_changed
     and (v_event.club_id is not null or v_event.decided_at is not null or public.own_area_ended(p_event_id))
     and v_event.status = 'published'
     and v_event.starts_at <= now()
     and not public.can_review_event(p_event_id)
     and (
       v_count > (select count(*) from public.event_days where event_id = p_event_id)
       or v_last > v_event.ends_at
       or exists (
         select 1 from public.event_days d
         left join jsonb_array_elements(p_days) with ordinality as x(d, n) on x.n = d.day_no
         where d.event_id = p_event_id and d.starts_at <= now()
           and (d.starts_at is distinct from (x.d ->> 'starts_at')::timestamptz
                or d.ends_at is distinct from (x.d ->> 'ends_at')::timestamptz)
       )
     ) then
    raise exception 'event_started' using errcode = '22023';
  end if;

  delete from public.event_days where event_id = p_event_id and day_no > v_count;

  insert into public.event_days (event_id, day_no, label, starts_at, ends_at)
  select p_event_id, x.n::smallint, nullif(trim(x.d ->> 'label'), ''),
         (x.d ->> 'starts_at')::timestamptz, (x.d ->> 'ends_at')::timestamptz
  from jsonb_array_elements(p_days) with ordinality as x(d, n)
  on conflict (event_id, day_no) do update
  set label = excluded.label, starts_at = excluded.starts_at, ends_at = excluded.ends_at;

  if v_changed then
    v_reapprove := (v_event.club_id is not null or v_event.decided_at is not null or public.own_area_ended(p_event_id))
      and v_event.status = 'published'
      and v_event.starts_at > now();

    begin
      update public.events
      set starts_at = v_first,
          ends_at = v_last,
          cert_min_days = least(cert_min_days, v_count),
          status = case when v_reapprove then 'pending'::public.event_status else status end,
          is_verified = case when v_reapprove then false else is_verified end,
          remarks = case when v_reapprove then null else remarks end,
          decided_by = case when v_reapprove then null else decided_by end,
          decided_at = case when v_reapprove then null else decided_at end
      where id = p_event_id;
    exception
      when check_violation or not_null_violation then
        raise exception 'invalid_event' using errcode = '22023';
    end;
  end if;

  return query select d.* from public.event_days d where d.event_id = p_event_id order by d.day_no;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Grants
-- ---------------------------------------------------------------------------
revoke all on function public.is_event_owner(uuid) from public, anon, authenticated;
revoke all on function public.own_area_ended(uuid) from public, anon, authenticated;
revoke all on function public.log_event_change() from public, anon, authenticated;
revoke all on function public.submit_event(uuid) from public, anon;
grant execute on function public.submit_event(uuid) to authenticated;
revoke all on function public.set_event_role(uuid, text, public.event_role, boolean) from public, anon;
grant execute on function public.set_event_role(uuid, text, public.event_role, boolean) to authenticated;
revoke all on function public.remove_event_helper(uuid, uuid) from public, anon;
grant execute on function public.remove_event_helper(uuid, uuid) to authenticated;
revoke all on function public.update_event(uuid, jsonb) from public, anon;
grant execute on function public.update_event(uuid, jsonb) to authenticated;
revoke all on function public.set_event_days(uuid, jsonb) from public, anon;
grant execute on function public.set_event_days(uuid, jsonb) to authenticated;
