-- T48: event days, per-day check-in, certificate rule and points.
-- Attendance stays one row per registration (the old app reads it with maybeSingle and
-- certificates.attendance_id is unique). The days a person came are rows in attendance_days.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------
create table public.event_days (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  day_no smallint not null check (day_no between 1 and 31),
  label text check (length(label) <= 60),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  constraint event_days_ends_after_start check (ends_at > starts_at),
  unique (event_id, day_no)
);

create table public.attendance_days (
  attendance_id uuid not null references public.attendance (id) on delete cascade,
  -- Checked at commit: deleting a whole event removes the days before the rows that use them.
  event_day_id bigint not null references public.event_days (id) deferrable initially deferred,
  mode public.attendance_mode not null,
  scanned_by uuid references public.profiles (id) on delete set null,
  checked_in_at timestamptz not null default now(),
  primary key (attendance_id, event_day_id)
);

create index attendance_days_event_day_id_idx on public.attendance_days (event_day_id);
create index attendance_days_scanned_by_idx on public.attendance_days (scanned_by) where scanned_by is not null;

alter table public.events
  add column cert_min_days smallint not null default 1
    constraint events_cert_min_days_check check (cert_min_days >= 1);

grant select (cert_min_days) on public.events to anon, authenticated;

create table public.certificate_decisions (
  attendance_id uuid primary key references public.attendance (id) on delete cascade,
  decision text not null check (decision in ('give', 'withhold')),
  reason text not null check (length(reason) between 3 and 300),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz not null default now()
);

create index certificate_decisions_decided_by_idx on public.certificate_decisions (decided_by);

create table public.point_awards (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  reason text not null check (reason in ('attended', 'volunteer', 'coordinator')),
  points integer not null check (points > 0),
  days integer not null check (days >= 1),
  -- Snapshot at award time, so a later profile edit does not move old points.
  batch smallint,
  institute_id smallint references public.institutes (id),
  department_id smallint references public.departments (id),
  awarded_at timestamptz not null default now(),
  unique (event_id, user_id)
);

create index point_awards_user_id_idx on public.point_awards (user_id);
create index point_awards_department_id_idx on public.point_awards (department_id);
create index point_awards_institute_id_idx on public.point_awards (institute_id);

revoke all on public.event_days, public.attendance_days, public.certificate_decisions, public.point_awards
  from anon, authenticated;
grant select on public.event_days to anon, authenticated;
grant select on public.attendance_days, public.point_awards to authenticated;
grant all on public.event_days, public.attendance_days, public.certificate_decisions, public.point_awards
  to service_role;

alter table public.event_days enable row level security;
alter table public.attendance_days enable row level security;
alter table public.certificate_decisions enable row level security;
alter table public.point_awards enable row level security;

-- Whoever may see the event may see its days: the events policies apply inside exists().
create policy "days are visible with their event"
  on public.event_days for select to anon, authenticated
  using (exists (select 1 from public.events e where e.id = event_id));

create policy "users see their own attendance days"
  on public.attendance_days for select to authenticated
  using (exists (
    select 1 from public.attendance a
    join public.registrations r on r.id = a.registration_id
    where a.id = attendance_id and r.user_id = (select auth.uid())
  ));

create policy "users see their own points"
  on public.point_awards for select to authenticated
  using (user_id = (select auth.uid()));

-- certificate_decisions has no client policy: it is read through certificate_list.

-- ---------------------------------------------------------------------------
-- 2. Points (internal)
-- ---------------------------------------------------------------------------
create function public.batch_from_student_id(p_student_id text)
returns smallint
language sql
immutable
set search_path = ''
as $$
  select case when p_student_id ~ '^[0-9]{2}' then (2000 + left(p_student_id, 2)::integer)::smallint end;
$$;

-- Students only. A day counts when the person was scanned or checked in, not when added by hand.
create function public.award_event_points(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.point_awards (user_id, event_id, reason, points, days, batch, institute_id, department_id)
  select r.user_id, e.id,
         case
           when h.role = 'coordinator' or h.is_team_lead then 'coordinator'
           when h.role = 'volunteer' then 'volunteer'
           else 'attended'
         end,
         case
           when h.role = 'coordinator' or h.is_team_lead then 20
           when h.role = 'volunteer' then 15
           else 10 + 3 * (d.days - 1)
         end,
         d.days,
         public.batch_from_student_id(p.student_id),
         p.institute_id,
         p.department_id
  from public.events e
  join public.registrations r on r.event_id = e.id
  join public.attendance a on a.registration_id = r.id
  join public.profiles p on p.id = r.user_id
  cross join lateral (
    select count(*)::integer as days from public.attendance_days ad
    where ad.attendance_id = a.id and ad.mode in ('scan', 'self')
  ) d
  -- An event admin runs the event, so is scored like any attendee.
  left join public.event_helpers h
    on h.event_id = e.id and h.user_id = r.user_id and h.role <> 'event_admin'
  where e.id = p_event_id
    and e.status = 'completed'
    and d.days > 0
    and p.student_id is not null
    and not p.is_staff
  on conflict (event_id, user_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Backfill. Runs before the triggers exist. Old rows are only read.
-- ---------------------------------------------------------------------------
insert into public.event_days (event_id, day_no, starts_at, ends_at)
select id, 1, starts_at, ends_at from public.events;

insert into public.attendance_days (attendance_id, event_day_id, mode, scanned_by, checked_in_at)
select a.id, d.id, a.mode, a.scanned_by, a.checked_in_at
from public.attendance a
join public.registrations r on r.id = a.registration_id
join public.event_days d on d.event_id = r.event_id and d.day_no = 1;

do $$
begin
  if (select count(*) from public.attendance_days) <> (select count(*) from public.attendance) then
    raise exception 'attendance_days backfill mismatch';
  end if;
  perform public.award_event_points(id) from public.events where status = 'completed';
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Triggers
-- ---------------------------------------------------------------------------
-- Keeps the days in step with the event window, which the old app still edits.
create function public.sync_event_days()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_first timestamptz;
  v_last timestamptz;
begin
  select count(*)::integer, min(starts_at), max(ends_at) into v_count, v_first, v_last
  from public.event_days where event_id = new.id;

  if v_count = 0 then
    insert into public.event_days (event_id, day_no, starts_at, ends_at)
    values (new.id, 1, new.starts_at, new.ends_at);
  elsif v_first = new.starts_at and v_last = new.ends_at then
    null;
  elsif v_count = 1 then
    update public.event_days set starts_at = new.starts_at, ends_at = new.ends_at where event_id = new.id;
  elsif tg_op = 'UPDATE' and new.starts_at - old.starts_at = new.ends_at - old.ends_at then
    update public.event_days
    set starts_at = starts_at + (new.starts_at - old.starts_at),
        ends_at = ends_at + (new.starts_at - old.starts_at)
    where event_id = new.id;
  else
    -- A window that no longer fits the days breaks the check, and update_event says invalid_event.
    update public.event_days d
    set starts_at = case when d.day_no = x.first_no then new.starts_at else d.starts_at end,
        ends_at = case when d.day_no = x.last_no then new.ends_at else d.ends_at end
    from (select min(day_no) as first_no, max(day_no) as last_no
          from public.event_days where event_id = new.id) x
    where d.event_id = new.id and d.day_no in (x.first_no, x.last_no);
  end if;
  return null;
end;
$$;

create trigger events_sync_days
after insert or update of starts_at, ends_at on public.events
for each row execute function public.sync_event_days();

-- The day a time belongs to: check-in opens 2 hours before a day and closes 2 hours after.
create function public.event_day_at(p_event_id uuid, p_at timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.event_days
  where event_id = p_event_id
    and p_at between starts_at - interval '2 hours' and ends_at + interval '2 hours'
  order by (p_at between starts_at and ends_at) desc, starts_at desc
  limit 1;
$$;

create function public.add_attendance_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_day bigint;
begin
  select event_id into v_event_id from public.registrations where id = new.registration_id;
  v_day := public.event_day_at(v_event_id, new.checked_in_at);
  if v_day is null then
    select id into v_day from public.event_days
    where event_id = v_event_id
    order by (starts_at <= new.checked_in_at) desc,
             case when starts_at <= new.checked_in_at then starts_at end desc,
             day_no
    limit 1;
  end if;
  insert into public.attendance_days (attendance_id, event_day_id, mode, scanned_by, checked_in_at)
  values (new.id, v_day, new.mode, new.scanned_by, new.checked_in_at)
  on conflict (attendance_id, event_day_id) do nothing;
  return null;
end;
$$;

create trigger attendance_add_day
after insert on public.attendance
for each row execute function public.add_attendance_day();

create function public.log_certificate_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.certificate_decisions;
  v_action text;
  v_event_id uuid;
  v_title text;
  v_user_id uuid;
begin
  if tg_op = 'DELETE' then
    v_row := old;
    v_action := 'certificate_decision_cleared';
  else
    if tg_op = 'UPDATE' then
      if old.decision = new.decision and old.reason = new.reason then
        return null;
      end if;
    end if;
    v_row := new;
    v_action := 'certificate_' || new.decision;
  end if;

  select e.id, e.title, r.user_id into v_event_id, v_title, v_user_id
  from public.attendance a
  join public.registrations r on r.id = a.registration_id
  join public.events e on e.id = r.event_id
  where a.id = v_row.attendance_id;
  -- Nothing to log when the whole event or account is being deleted.
  if found then
    perform public.log_change(v_action, v_title, v_event_id, v_user_id,
                              jsonb_build_object('reason', v_row.reason));
  end if;
  return null;
end;
$$;

create trigger certificate_decisions_log
after insert or update or delete on public.certificate_decisions
for each row execute function public.log_certificate_decision();

-- ---------------------------------------------------------------------------
-- 5. Days of an event
-- ---------------------------------------------------------------------------
create function public.set_event_days(p_event_id uuid, p_days jsonb)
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
      and (e.club_id is not null or e.decided_at is not null) and public.can_review_event(e.id)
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
     and (v_event.club_id is not null or v_event.decided_at is not null)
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
    v_reapprove := (v_event.club_id is not null or v_event.decided_at is not null)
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

create function public.event_day_counts(p_event_id uuid)
returns table (day_id bigint, day_no smallint, label text, starts_at timestamptz, ends_at timestamptz, checked_in integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.can_check_in(p_event_id) or public.can_see_registrations(p_event_id)) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  return query
    select d.id, d.day_no, d.label, d.starts_at, d.ends_at,
           (select count(*)::integer from public.attendance_days ad where ad.event_day_id = d.id)
    from public.event_days d
    where d.event_id = p_event_id
    order by d.day_no;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Check-in records the day. The answers keep their old keys.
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
  v_day bigint;
  v_added boolean;
  v_rows integer;
  v_full boolean;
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
  v_day := public.event_day_at(p_event_id, now());
  if v_event.status <> 'published' or v_day is null then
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

  -- A first check-in gets its day row from the trigger. Later days are added here.
  if v_attendance_id is not null then
    v_added := true;
  else
    insert into public.attendance_days (attendance_id, event_day_id, mode, scanned_by)
    select a.id, v_day, 'scan', v_uid from public.attendance a where a.registration_id = v_registration.id
    on conflict (attendance_id, event_day_id) do nothing;
    get diagnostics v_rows = row_count;
    v_added := v_rows > 0;
  end if;

  select * into v_profile from public.profiles where id = v_registration.user_id;
  v_full := public.can_see_registrations(p_event_id);

  return jsonb_build_object(
    'status', case when v_added then 'ok' else 'already' end,
    'full_name', v_profile.full_name,
    'student_id', case when v_full then v_profile.student_id end,
    'verification_status', case when v_full then v_profile.verification_status end,
    'avatar_url', v_profile.avatar_url,
    'day_no', (select day_no from public.event_days where id = v_day),
    'days_total', (select count(*) from public.event_days where event_id = p_event_id)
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
  v_day bigint;
  v_added boolean;
  v_rows integer;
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
  v_day := public.event_day_at(p_event_id, now());
  if v_event.status <> 'published' or v_day is null then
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

  if v_attendance_id is not null then
    v_added := true;
  else
    insert into public.attendance_days (attendance_id, event_day_id, mode)
    select a.id, v_day, 'self' from public.attendance a where a.registration_id = v_registration.id
    on conflict (attendance_id, event_day_id) do nothing;
    get diagnostics v_rows = row_count;
    v_added := v_rows > 0;
  end if;

  return jsonb_build_object(
    'status', case when v_added then 'ok' else 'already' end,
    'event_title', v_event.title,
    'day_no', (select day_no from public.event_days where id = v_day),
    'days_total', (select count(*) from public.event_days where event_id = p_event_id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Certificates
-- ---------------------------------------------------------------------------
-- Internal. Issues what is due for an event, or for one attendance.
create function public.issue_certificates(p_event_id uuid, p_attendance_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.certificates (attendance_id, snapshot)
  select a.id,
         jsonb_build_object(
           'student_name', p.full_name,
           'student_id', p.student_id,
           'verification_status', p.verification_status,
           'event_title', e.title,
           'event_starts_at', e.starts_at,
           'venue', e.venue,
           'issuer', e.organizer_name,
           'days_attended', d.days,
           'days_total', (select count(*) from public.event_days x where x.event_id = e.id)
         )
  from public.events e
  join public.registrations r on r.event_id = e.id
  join public.attendance a on a.registration_id = r.id
  join public.profiles p on p.id = r.user_id
  cross join lateral (
    select count(*)::integer as days from public.attendance_days ad where ad.attendance_id = a.id
  ) d
  left join public.certificate_decisions c on c.attendance_id = a.id
  where e.id = p_event_id
    and (p_attendance_id is null or a.id = p_attendance_id)
    and (d.days >= e.cert_min_days or c.decision = 'give')
    and c.decision is distinct from 'withhold'
  on conflict (attendance_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.complete_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_issued integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status not in ('published', 'completed') then
    raise exception 'event_not_open' using errcode = '22023';
  end if;
  -- The last day must have started.
  if now() < v_event.starts_at
     or now() < (select max(starts_at) from public.event_days where event_id = p_event_id) then
    raise exception 'event_not_started' using errcode = '22023';
  end if;

  if v_event.status = 'published' then
    update public.events
    set status = 'completed', completed_at = now(), completed_by = v_uid
    where id = p_event_id;
  end if;

  v_issued := public.issue_certificates(p_event_id);
  perform public.award_event_points(p_event_id);

  return jsonb_build_object(
    'issued', v_issued,
    'total', (select count(*) from public.certificates c
              join public.attendance a on a.id = c.attendance_id
              join public.registrations r on r.id = a.registration_id
              where r.event_id = p_event_id)
  );
end;
$$;

create function public.set_certificate_rule(p_event_id uuid, p_min_days smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status in ('completed', 'cancelled') then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;
  if p_min_days is null or p_min_days < 1 then
    raise exception 'invalid_days' using errcode = '22023';
  end if;
  if p_min_days > (select count(*) from public.event_days where event_id = p_event_id) then
    raise exception 'min_days_too_high' using errcode = '22023';
  end if;
  update public.events set cert_min_days = p_min_days where id = p_event_id;
end;
$$;

create function public.certificate_list(p_event_id uuid)
returns table (user_id uuid, full_name text, student_id text, days_attended integer, days_total integer,
               qualifies boolean, decision text, reason text, serial text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_event_organizer(p_event_id) or exists (
    select 1 from public.events e
    where e.id = p_event_id and public.is_scope_admin(e.institute_id, e.department_id)
  )) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  return query
    select r.user_id, p.full_name, p.student_id, d.days,
           (select count(*)::integer from public.event_days x where x.event_id = e.id),
           d.days >= e.cert_min_days,
           c.decision, c.reason, cert.serial
    from public.events e
    join public.registrations r on r.event_id = e.id
    join public.attendance a on a.registration_id = r.id
    join public.profiles p on p.id = r.user_id
    cross join lateral (
      select count(*)::integer as days from public.attendance_days ad where ad.attendance_id = a.id
    ) d
    left join public.certificate_decisions c on c.attendance_id = a.id
    left join public.certificates cert on cert.attendance_id = a.id
    where e.id = p_event_id
    order by p.full_name, r.user_id;
end;
$$;

create function public.set_certificate_decision(p_event_id uuid, p_user_id uuid, p_decision text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_attendance_id uuid;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  -- The same lock as complete_event, so a decision cannot slip past an issue in progress.
  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status = 'cancelled' then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;
  if p_decision is null or p_decision not in ('give', 'withhold', 'clear') then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;

  select a.id into v_attendance_id
  from public.attendance a
  join public.registrations r on r.id = a.registration_id
  where r.event_id = p_event_id and r.user_id = p_user_id;
  if not found then
    raise exception 'not_attended' using errcode = '22023';
  end if;
  if exists (select 1 from public.certificates where attendance_id = v_attendance_id) then
    raise exception 'certificate_already_issued' using errcode = '22023';
  end if;

  if p_decision = 'clear' then
    delete from public.certificate_decisions where attendance_id = v_attendance_id;
    -- Lifting a 'withhold' on a finished event gives the certificate the rule already earned.
    if v_event.status = 'completed' then
      perform public.issue_certificates(p_event_id, v_attendance_id);
    end if;
    return;
  end if;
  if length(v_reason) not between 3 and 300 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  insert into public.certificate_decisions (attendance_id, decision, reason, decided_by)
  values (v_attendance_id, p_decision, v_reason, auth.uid())
  on conflict (attendance_id) do update
  set decision = excluded.decision, reason = excluded.reason,
      decided_by = excluded.decided_by, decided_at = now();

  if p_decision = 'give' and v_event.status = 'completed' then
    perform public.issue_certificates(p_event_id, v_attendance_id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Function grants
-- ---------------------------------------------------------------------------
revoke all on function public.batch_from_student_id(text) from public, anon, authenticated;
revoke all on function public.award_event_points(uuid) from public, anon, authenticated;
revoke all on function public.sync_event_days() from public, anon, authenticated;
revoke all on function public.event_day_at(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.add_attendance_day() from public, anon, authenticated;
revoke all on function public.log_certificate_decision() from public, anon, authenticated;
revoke all on function public.issue_certificates(uuid, uuid) from public, anon, authenticated;

revoke all on function public.set_event_days(uuid, jsonb) from public, anon;
grant execute on function public.set_event_days(uuid, jsonb) to authenticated;
revoke all on function public.event_day_counts(uuid) from public, anon;
grant execute on function public.event_day_counts(uuid) to authenticated;
revoke all on function public.set_certificate_rule(uuid, smallint) from public, anon;
grant execute on function public.set_certificate_rule(uuid, smallint) to authenticated;
revoke all on function public.certificate_list(uuid) from public, anon;
grant execute on function public.certificate_list(uuid) to authenticated;
revoke all on function public.set_certificate_decision(uuid, uuid, text, text) from public, anon;
grant execute on function public.set_certificate_decision(uuid, uuid, text, text) to authenticated;

-- create or replace keeps the old grants. Stated again so this file reads on its own.
revoke all on function public.check_in_by_ticket(uuid, text) from public, anon;
grant execute on function public.check_in_by_ticket(uuid, text) to authenticated;
revoke all on function public.self_check_in(uuid, text) from public, anon;
grant execute on function public.self_check_in(uuid, text) to authenticated;
revoke all on function public.complete_event(uuid) from public, anon;
grant execute on function public.complete_event(uuid) to authenticated;
