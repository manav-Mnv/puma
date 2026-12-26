-- T24 (ADR-012): simpler user levels.
--   Host      comes from being on a club's team (2 to 5 people, all equal), or from being faculty.
--   Approver  (AD/HOD) sees and decides only the requests of their own department.
--   Admin     at most 3 people. Super Admin is never granted from the app.
--   Change log: every approval, role change, team change and event edit, readable by the Super Admin.
-- The role 'club_lead' stays in the database, but nobody assigns it: it follows the club team.

-- ---------------------------------------------------------------------------
-- 1. Club teams
-- ---------------------------------------------------------------------------
alter table public.club_members add column is_team boolean not null default false;

create function public.my_team_clubs()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.club_id from public.club_members m
  join public.clubs c on c.id = m.club_id
  where m.user_id = auth.uid() and m.is_team and c.status = 'approved';
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.my_role() in ('admin', 'super_admin'), false);
$$;

-- An approver's department. Null for everyone else, so it never matches.
create function public.my_department()
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select department_id from public.profiles where id = auth.uid() and role = 'ad';
$$;

-- Keeps the 'club_lead' role equal to "is on the team of an approved club".
create function public.sync_host_role(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_on_team boolean := exists (
    select 1 from public.club_members m join public.clubs c on c.id = m.club_id
    where m.user_id = p_user_id and m.is_team and c.status = 'approved'
  );
begin
  update public.profiles
  set role = case when v_on_team then 'club_lead' else 'student' end::public.app_role
  where id = p_user_id
    and role = case when v_on_team then 'student' else 'club_lead' end::public.app_role;
end;
$$;

-- Today's club leads become the first member of their club's team.
insert into public.club_members (club_id, user_id, is_team)
select id, lead_id, true from public.clubs where status = 'approved'
on conflict (club_id, user_id) do update set is_team = true;

do $$
begin
  perform public.sync_host_role(id) from public.profiles where role in ('student', 'club_lead');
end;
$$;

-- People of a club, for its team and for Admins. The ID is cut to its last 4
-- characters: enough to tell two people with the same name apart.
create function public.club_people(p_club_id uuid)
returns table (user_id uuid, full_name text, id_ending text, on_team boolean, joined_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or p_club_id in (select public.my_team_clubs())) then
    raise exception 'not_club_team' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, right(coalesce(p.student_id, p.staff_mis_id), 4), m.is_team, m.joined_at
    from public.club_members m join public.profiles p on p.id = m.user_id
    where m.club_id = p_club_id
    order by m.is_team desc, p.full_name nulls last
    limit 500;
end;
$$;

-- Add or remove a team member. The team manages itself; an Admin can hand a club
-- to new people when the old team graduates.
create function public.set_club_team(p_club_id uuid, p_user_id uuid, p_on_team boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin boolean := public.is_admin();
  v_club public.clubs;
  v_now boolean;
  v_size int;
begin
  -- The lock makes two changes at the same moment wait for each other, so the size stays right.
  select * into v_club from public.clubs where id = p_club_id for update;
  if not (v_admin or p_club_id in (select public.my_team_clubs())) then
    raise exception 'not_club_team' using errcode = '42501';
  end if;
  if v_club.status is distinct from 'approved' then
    raise exception 'club_not_open' using errcode = '22023';
  end if;
  select is_team into v_now from public.club_members where club_id = p_club_id and user_id = p_user_id;
  if v_now is null then
    raise exception 'not_club_member' using errcode = '22023';
  end if;
  if v_now = p_on_team then
    return;
  end if;

  select count(*) into v_size from public.club_members where club_id = p_club_id and is_team;
  if p_on_team and v_size >= 5 then
    raise exception 'club_team_full' using errcode = '22023';
  end if;
  if not p_on_team and v_size <= 2 and not v_admin then
    raise exception 'club_team_too_small' using errcode = '22023';
  end if;

  update public.club_members set is_team = p_on_team where club_id = p_club_id and user_id = p_user_id;
  perform public.notify(p_user_id, 'club_team',
    case when p_on_team then 'You’re on a club team' else 'You’re no longer on a club team' end,
    v_club.name, '/clubs');
end;
$$;

create or replace function public.leave_club(p_club_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.clubs where id = p_club_id for update;
  if p_club_id in (select public.my_team_clubs())
     and (select count(*) from public.club_members where club_id = p_club_id and is_team) <= 2 then
    raise exception 'club_team_too_small' using errcode = '22023';
  end if;
  delete from public.club_members where club_id = p_club_id and user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Who runs an event: the person who made it, or the whole team of its club.
--    A person who leaves the team loses the club's events with it.
-- ---------------------------------------------------------------------------
create or replace function public.is_event_organizer(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.events e
    where e.id = p_event_id
      and case when e.club_id is null then e.creator_id = auth.uid()
               else e.club_id in (select public.my_team_clubs()) end
  );
$$;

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
  -- Faculty and above publish their own events at once. A club's event always
  -- waits for an approver, whoever on the team sends it.
  v_direct boolean := v_club_id is null;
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

  begin
    insert into public.events (title, description, venue, starts_at, ends_at, department_id, club_id,
                               creator_id, creator_role, organizer_name, status, is_verified)
    values (
      trim(p ->> 'title'),
      coalesce(trim(p ->> 'description'), ''),
      trim(p ->> 'venue'),
      (p ->> 'starts_at')::timestamptz,
      (p ->> 'ends_at')::timestamptz,
      -- The club decides which approver gets its event, not the person who sends it.
      case when v_direct then (p ->> 'department_id')::smallint else v_club.department_id end,
      v_club_id,
      v_uid, v_role,
      coalesce(v_club.name, (select full_name from public.profiles where id = v_uid), ''),
      case when v_direct then 'published' else 'pending' end::public.event_status,
      v_direct
    )
    returning * into v_event;
  exception
    when check_violation or not_null_violation then
      raise exception 'invalid_event' using errcode = '22023';
  end;

  return v_event;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Departments and approvers
-- ---------------------------------------------------------------------------
create function public.add_department(p_institute_id smallint, p_name text)
returns public.departments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_department public.departments;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if length(v_name) not between 2 and 80 or not exists (select 1 from public.institutes where id = p_institute_id) then
    raise exception 'invalid_department' using errcode = '22023';
  end if;
  select * into v_department from public.departments
  where institute_id = p_institute_id and lower(name) = lower(v_name);
  if not found then
    insert into public.departments (institute_id, name) values (p_institute_id, v_name) returning * into v_department;
  end if;
  return v_department;
end;
$$;

-- One rule for the queue, for deciding, and for seeing a waiting club.
-- Nobody decides their own request. The Super Admin can, for emergencies; it is logged.
create function public.can_review(p_department_id smallint, p_requester_id uuid, p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case public.my_role()
    when 'super_admin' then true
    when 'admin' then p_requester_id <> auth.uid() and (p_club_id is null or p_club_id not in (select public.my_team_clubs()))
    when 'ad' then coalesce(p_department_id = public.my_department(), false)
      and p_requester_id <> auth.uid() and (p_club_id is null or p_club_id not in (select public.my_team_clubs()))
    else false
  end;
$$;

drop function public.request_club(text, text);
create function public.request_club(p_name text, p_description text, p_department_id smallint default null)
returns public.clubs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club public.clubs;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and onboarded_at is not null) then
    raise exception 'profile_incomplete' using errcode = '42501';
  end if;
  begin
    insert into public.clubs (name, description, lead_id, department_id)
    values (trim(p_name), coalesce(trim(p_description), ''), auth.uid(), p_department_id)
    returning * into v_club;
  exception
    when unique_violation then raise exception 'club_name_taken' using errcode = '23505';
    when check_violation or foreign_key_violation then raise exception 'invalid_club' using errcode = '22023';
  end;
  return v_club;
end;
$$;

-- An Admin moves a club to a department. Its waiting events move with it.
create function public.set_club_department(p_club_id uuid, p_department_id smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if not exists (select 1 from public.departments where id = p_department_id) then
    raise exception 'invalid_department' using errcode = '22023';
  end if;
  update public.clubs set department_id = p_department_id where id = p_club_id;
  update public.events set department_id = p_department_id where club_id = p_club_id and status = 'pending';
end;
$$;

drop function public.review_queue();
create function public.review_queue()
returns table (
  kind text,
  id uuid,
  title text,
  detail text,
  requester_name text,
  created_at timestamptz,
  overdue boolean,
  department text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_reviewer() then
    raise exception 'not_reviewer' using errcode = '42501';
  end if;
  return query
    select 'club'::text, c.id, c.name, c.description, p.full_name, c.created_at,
           c.created_at < now() - interval '2 days', d.name
    from public.clubs c
    join public.profiles p on p.id = c.lead_id
    left join public.departments d on d.id = c.department_id
    where c.status = 'pending' and public.can_review(c.department_id, c.lead_id, c.id)
    union all
    select 'event'::text, e.id, e.title,
           e.organizer_name || ' · ' || e.venue || ' · ' || to_char(e.starts_at at time zone 'Asia/Kolkata', 'DD Mon HH24:MI'),
           p.full_name, e.created_at, e.created_at < now() - interval '2 days', d.name
    from public.events e
    join public.profiles p on p.id = e.creator_id
    left join public.departments d on d.id = e.department_id
    where e.status = 'pending' and public.can_review(e.department_id, e.creator_id, e.club_id)
    order by 6;
end;
$$;

create or replace function public.decide_request(p_kind text, p_id uuid, p_approve boolean, p_remarks text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club public.clubs;
  v_event public.events;
begin
  if not public.is_reviewer() then
    raise exception 'not_reviewer' using errcode = '42501';
  end if;
  if not p_approve and coalesce(trim(p_remarks), '') = '' then
    raise exception 'remarks_required' using errcode = '22023';
  end if;

  if p_kind = 'club' then
    select * into v_club from public.clubs where id = p_id for update;
    if not found or v_club.status <> 'pending' then
      raise exception 'request_not_pending' using errcode = '22023';
    end if;
    if not public.can_review(v_club.department_id, v_club.lead_id, v_club.id) then
      raise exception 'not_your_request' using errcode = '42501';
    end if;
    update public.clubs
    set status = case when p_approve then 'approved' else 'rejected' end::public.club_status,
        remarks = nullif(trim(p_remarks), ''), decided_by = auth.uid(), decided_at = now()
    where id = p_id;
    if p_approve then
      -- The person who asked is the first one on the team.
      insert into public.club_members (club_id, user_id, is_team) values (p_id, v_club.lead_id, true)
      on conflict (club_id, user_id) do update set is_team = true;
    end if;
  elsif p_kind = 'event' then
    select * into v_event from public.events where id = p_id for update;
    if not found or v_event.status <> 'pending' then
      raise exception 'request_not_pending' using errcode = '22023';
    end if;
    if not public.can_review(v_event.department_id, v_event.creator_id, v_event.club_id) then
      raise exception 'not_your_request' using errcode = '42501';
    end if;
    update public.events
    set status = case when p_approve then 'published' else 'rejected' end::public.event_status,
        is_verified = p_approve,
        remarks = nullif(trim(p_remarks), ''), decided_by = auth.uid(), decided_at = now()
    where id = p_id;
  else
    raise exception 'invalid_request_kind' using errcode = '22023';
  end if;
end;
$$;

-- The attendance sheet holds student names and IDs: an approver gets it only for their department.
create or replace function public.event_roster(p_event_id uuid)
returns table (
  full_name text,
  student_id text,
  parul_email text,
  verification_status text,
  course text,
  year smallint,
  registered_at timestamptz,
  checked_in_at timestamptz,
  check_in_mode text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_event_organizer(p_event_id) or exists (
    select 1 from public.events e where e.id = p_event_id and e.department_id = public.my_department()
  )) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  return query
    select p.full_name, coalesce(p.student_id, p.staff_mis_id), p.parul_email,
           p.verification_status::text, p.course, p.year,
           r.created_at, a.checked_in_at, a.mode::text
    from public.registrations r
    join public.profiles p on p.id = r.user_id
    left join public.attendance a on a.registration_id = r.id
    where r.event_id = p_event_id and r.status = 'registered'
    order by p.full_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Roles
-- ---------------------------------------------------------------------------
drop function public.set_role(uuid, public.app_role);
create function public.set_role(p_user_id uuid, p_role public.app_role, p_department_id smallint default null)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me public.app_role := public.my_role();
  v_profile public.profiles;
begin
  if v_me is null or v_me not in ('admin', 'super_admin') then
    raise exception 'not_allowed_to_set_role' using errcode = '42501';
  end if;
  if p_role = 'super_admin' or (p_role = 'admin' and v_me <> 'super_admin') then
    raise exception 'not_allowed_to_set_role' using errcode = '42501';
  end if;
  if p_role = 'club_lead' then
    raise exception 'host_comes_from_team' using errcode = '22023';
  end if;
  if p_role = 'ad' and not exists (select 1 from public.departments where id = p_department_id) then
    raise exception 'department_required' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;
  if v_profile.role = 'super_admin' or (v_profile.role = 'admin' and v_me <> 'super_admin') then
    raise exception 'not_allowed_to_set_role' using errcode = '42501';
  end if;
  if p_role <> 'student' and v_profile.verification_status <> 'verified' then
    raise exception 'staff_requires_parul_email' using errcode = '22023';
  end if;
  -- Only the one Super Admin gets here, so two requests cannot pass this together.
  if p_role = 'admin' and v_profile.role <> 'admin'
     and (select count(*) from public.profiles where role = 'admin') >= 3 then
    raise exception 'too_many_admins' using errcode = '22023';
  end if;

  update public.profiles
  set role = p_role, department_id = case when p_role = 'ad' then p_department_id end
  where id = p_user_id;
  -- A student who is on a club team stays a host.
  perform public.sync_host_role(p_user_id);
  select * into v_profile from public.profiles where id = p_user_id;
  return v_profile;
end;
$$;

drop function public.admin_find_profiles(text);
create function public.admin_find_profiles(p_query text)
returns table (
  id uuid,
  full_name text,
  parul_email text,
  personal_email text,
  student_id text,
  role public.app_role,
  verification_status public.verification_status,
  department_id smallint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_term text := '%' || lower(trim(coalesce(p_query, ''))) || '%';
begin
  if not public.is_admin() then
    raise exception 'not_allowed_to_set_role' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_query, ''))) < 3 then
    return;
  end if;
  return query
    select p.id, p.full_name, p.parul_email, p.personal_email, p.student_id, p.role, p.verification_status, p.department_id
    from public.profiles p
    where lower(coalesce(p.full_name, '')) like v_term
       or lower(coalesce(p.parul_email, '')) like v_term
       or lower(coalesce(p.personal_email, '')) like v_term
       or lower(coalesce(p.student_id, '')) like v_term
    order by p.full_name nulls last
    limit 20;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Change log. Written by triggers, so a change made with SQL is logged too.
--    People are stored as IDs without a foreign key: when an account is deleted,
--    the log stays and the name goes.
-- ---------------------------------------------------------------------------
create table public.change_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid,
  action text not null,
  subject text,
  target_id uuid,
  person_id uuid,
  details jsonb not null default '{}'::jsonb
);

create function public.log_change(p_action text, p_subject text, p_target_id uuid, p_person_id uuid, p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.change_log (actor_id, action, subject, target_id, person_id, details)
  values (auth.uid(), p_action, p_subject, p_target_id, p_person_id, p_details);
$$;

create function public.log_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.log_change('role_changed', null, null, new.id, jsonb_strip_nulls(jsonb_build_object(
    'from', old.role, 'to', new.role,
    'department', (select name from public.departments where id = new.department_id))));
  return null;
end;
$$;
create trigger profiles_log after update of role, department_id on public.profiles
for each row when (old.role is distinct from new.role or old.department_id is distinct from new.department_id)
execute function public.log_role_change();

create function public.log_club_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_change('club_requested', new.name, new.id, null);
    return null;
  end if;
  if new.status is distinct from old.status then
    perform public.log_change('club_' || new.status, new.name, new.id, null,
      jsonb_strip_nulls(jsonb_build_object('remarks', new.remarks)));
    -- A club that opens or closes changes who is a host.
    perform public.sync_host_role(user_id) from public.club_members where club_id = new.id and is_team;
  end if;
  if new.department_id is distinct from old.department_id then
    perform public.log_change('club_department_changed', new.name, new.id, null, jsonb_strip_nulls(jsonb_build_object(
      'from', (select name from public.departments where id = old.department_id),
      'to', (select name from public.departments where id = new.department_id))));
  end if;
  return null;
end;
$$;
create trigger clubs_log after insert or update on public.clubs
for each row execute function public.log_club_change();

create function public.on_club_team_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_was boolean := tg_op <> 'INSERT' and old.is_team;
  v_is boolean := tg_op <> 'DELETE' and new.is_team;
  v_club uuid := case when tg_op = 'DELETE' then old.club_id else new.club_id end;
  v_user uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
begin
  if v_was <> v_is then
    perform public.log_change(case when v_is then 'team_added' else 'team_removed' end,
      (select name from public.clubs where id = v_club), v_club, v_user);
    perform public.sync_host_role(v_user);
  end if;
  return null;
end;
$$;
create trigger club_members_team after insert or update or delete on public.club_members
for each row execute function public.on_club_team_change();

create function public.log_event_change()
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
      case when old.status = 'pending' and new.status = 'published' then 'event_approved' else 'event_' || new.status end,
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
create trigger events_log after insert or update on public.events
for each row execute function public.log_event_change();

create function public.log_department()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.log_change('department_added', new.name, null, null);
  return null;
end;
$$;
create trigger departments_log after insert on public.departments
for each row execute function public.log_department();

create function public.read_change_log(p_before bigint default null, p_limit integer default 50)
returns table (
  id bigint,
  created_at timestamptz,
  actor_name text,
  action text,
  subject text,
  person_name text,
  details jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.my_role() is distinct from 'super_admin' then
    raise exception 'not_super_admin' using errcode = '42501';
  end if;
  return query
    select l.id, l.created_at, a.full_name, l.action, l.subject, p.full_name, l.details
    from public.change_log l
    left join public.profiles a on a.id = l.actor_id
    left join public.profiles p on p.id = l.person_id
    where p_before is null or l.id < p_before
    order by l.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 100);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Alerts: a new request goes to the department's approvers. If the department
--    has none, or nobody answers in 2 days, it goes to the Admins.
-- ---------------------------------------------------------------------------
create function public.alert_reviewers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(new);
  v_department smallint := (v_row ->> 'department_id')::smallint;
  v_requester uuid := coalesce(v_row ->> 'lead_id', v_row ->> 'creator_id')::uuid;
  v_club uuid := (v_row ->> 'club_id')::uuid;
begin
  insert into public.notifications (user_id, kind, title, body, link)
  with people as (
    select p.id, p.role from public.profiles p
    where p.id <> v_requester
      and (p.role in ('admin', 'super_admin') or (p.role = 'ad' and p.department_id = v_department))
      and not exists (select 1 from public.club_members m where m.club_id = v_club and m.user_id = p.id and m.is_team)
  )
  select id, 'request', case when tg_table_name = 'clubs' then 'New club to review' else 'New event to review' end,
         coalesce(v_row ->> 'name', v_row ->> 'title'), '/manage'
  from people
  where role = 'ad' or not exists (select 1 from people where role = 'ad');
  return null;
end;
$$;
create trigger clubs_alert after insert on public.clubs
for each row when (new.status = 'pending') execute function public.alert_reviewers();
create trigger events_alert after insert on public.events
for each row when (new.status = 'pending') execute function public.alert_reviewers();

create function public.remind_overdue_requests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int := (select count(*) from public.clubs where status = 'pending' and created_at < now() - interval '2 days')
               + (select count(*) from public.events where status = 'pending' and created_at < now() - interval '2 days');
begin
  if v_count > 0 then
    insert into public.notifications (user_id, kind, title, body, link)
    select id, 'request', 'Requests waiting more than 2 days', v_count || ' to review', '/manage'
    from public.profiles where role in ('admin', 'super_admin');
  end if;
  return v_count;
end;
$$;

do $$
begin
  perform cron.schedule('edge-overdue-requests', '30 3 * * *', 'select public.remind_overdue_requests()'); -- 09:00 IST
exception when others then
  raise notice 'pg_cron not available: overdue reminder not scheduled (%).', sqlerrm;
end;
$$;

create or replace function public.notify_on_club_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending' and new.status in ('approved', 'rejected') then
    perform public.notify(new.lead_id, 'decision',
      case when new.status = 'approved' then 'Club approved. Now add your team' else 'Club not approved' end,
      new.name || coalesce(': ' || new.remarks, ''), '/clubs');
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Grants + RLS
-- ---------------------------------------------------------------------------
alter table public.change_log enable row level security;
revoke all on public.change_log from anon, authenticated, service_role;
grant select on public.change_log to authenticated;
-- Nobody edits or deletes the log through the API, the server key included.
grant select on public.change_log to service_role;
create policy "the super admin reads the change log"
  on public.change_log for select to authenticated
  using ((select public.my_role()) = 'super_admin');

drop policy "creators see their own events" on public.events;
create policy "hosts see their own events"
  on public.events for select to authenticated
  using (creator_id = (select auth.uid()) or club_id in (select public.my_team_clubs()));

drop policy "approved clubs are visible" on public.clubs;
create policy "approved clubs are visible"
  on public.clubs for select to authenticated
  using (status = 'approved' or lead_id = (select auth.uid()) or public.can_review(department_id, lead_id, id));

revoke all on function public.my_team_clubs() from public, anon;
grant execute on function public.my_team_clubs() to authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.can_review(smallint, uuid, uuid) from public, anon;
grant execute on function public.can_review(smallint, uuid, uuid) to authenticated;
revoke all on function public.club_people(uuid) from public, anon;
grant execute on function public.club_people(uuid) to authenticated;
revoke all on function public.set_club_team(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_club_team(uuid, uuid, boolean) to authenticated;
revoke all on function public.leave_club(uuid) from public, anon;
grant execute on function public.leave_club(uuid) to authenticated;
revoke all on function public.add_department(smallint, text) from public, anon;
grant execute on function public.add_department(smallint, text) to authenticated;
revoke all on function public.set_club_department(uuid, smallint) from public, anon;
grant execute on function public.set_club_department(uuid, smallint) to authenticated;
revoke all on function public.request_club(text, text, smallint) from public, anon;
grant execute on function public.request_club(text, text, smallint) to authenticated;
revoke all on function public.review_queue() from public, anon;
grant execute on function public.review_queue() to authenticated;
revoke all on function public.set_role(uuid, public.app_role, smallint) from public, anon;
grant execute on function public.set_role(uuid, public.app_role, smallint) to authenticated;
revoke all on function public.admin_find_profiles(text) from public, anon;
grant execute on function public.admin_find_profiles(text) to authenticated;
revoke all on function public.read_change_log(bigint, integer) from public, anon;
grant execute on function public.read_change_log(bigint, integer) to authenticated;

revoke all on function public.my_department() from public, anon, authenticated;
revoke all on function public.sync_host_role(uuid) from public, anon, authenticated;
revoke all on function public.log_change(text, text, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.log_role_change() from public, anon, authenticated;
revoke all on function public.log_club_change() from public, anon, authenticated;
revoke all on function public.log_event_change() from public, anon, authenticated;
revoke all on function public.log_department() from public, anon, authenticated;
revoke all on function public.on_club_team_change() from public, anon, authenticated;
revoke all on function public.alert_reviewers() from public, anon, authenticated;
revoke all on function public.remind_overdue_requests() from public, anon, authenticated;
