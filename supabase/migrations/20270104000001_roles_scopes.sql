-- T47 (ADR-018, ADR-021): roles and scopes.
--   Admin        = rows in admin_scopes (one institute or one department). profiles.role mirrors it as 'ad'.
--   Old 'admin'  = keeps its powers, but cannot approve university-level events. Nothing new grants it.
--   Event roles  = event_admin, coordinator, volunteer (event_helpers.role).
-- The Android app already in use keeps working: no existing signature or return shape changes.

-- ---------------------------------------------------------------------------
-- 1. Schema
-- ---------------------------------------------------------------------------
create type public.event_role as enum ('event_admin', 'coordinator', 'volunteer');

create table public.admin_scopes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  institute_id smallint references public.institutes (id),
  department_id smallint references public.departments (id),
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint admin_scopes_one_scope check (num_nonnulls(institute_id, department_id) = 1),
  constraint admin_scopes_unique unique nulls not distinct (user_id, institute_id, department_id)
);

create index admin_scopes_institute_id_idx on public.admin_scopes (institute_id);
create index admin_scopes_department_id_idx on public.admin_scopes (department_id);
create index admin_scopes_granted_by_idx on public.admin_scopes (granted_by);

alter table public.event_helpers
  add column role public.event_role not null default 'volunteer',
  add column is_team_lead boolean not null default false,
  add constraint event_helpers_team_lead_check check (not is_team_lead or role = 'coordinator');

alter table public.clubs
  add column institute_id smallint references public.institutes (id),
  add constraint clubs_one_parent_check check (num_nonnulls(institute_id, department_id) <= 1);

alter table public.events
  add column institute_id smallint references public.institutes (id),
  add column helper_limit smallint not null default 10
    constraint events_helper_limit_check check (helper_limit between 10 and 200),
  add constraint events_one_parent_check check (num_nonnulls(institute_id, department_id) <= 1);

create index clubs_institute_id_idx on public.clubs (institute_id);
create index events_institute_id_idx on public.events (institute_id);

grant select (institute_id, helper_limit) on public.events to anon, authenticated;

-- New columns go at the end, so the order the old app knows stays the same.
create or replace view public.event_feed
with (security_invoker = true)
as
select
  e.id, e.title, e.description, e.venue, e.starts_at, e.ends_at, e.department_id,
  e.creator_id, e.creator_role, e.organizer_name, e.status, e.is_verified, e.cover_url,
  e.created_at, public.event_registered_count(e.id) as registered_count,
  e.club_id, e.remarks, e.seat_limit, public.event_waiting_count(e.id) as waiting_count,
  e.institute_id, e.helper_limit
from public.events e;

grant select on public.event_feed to anon, authenticated;

-- Today's approvers become department admins. The log trigger is created later,
-- so this copy is not written to the change log as if someone had done it today.
insert into public.admin_scopes (user_id, department_id)
select id, department_id from public.profiles where role = 'ad' and department_id is not null;

-- ---------------------------------------------------------------------------
-- 2. Triggers
-- ---------------------------------------------------------------------------
-- Keeps scopes in step with the old set_role, which the app still calls.
create function public.sync_admin_scopes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role <> 'ad' then
    if old.role is distinct from new.role then
      delete from public.admin_scopes where user_id = new.id;
    end if;
    return null;
  end if;
  if old.role = 'ad' and old.department_id is distinct from new.department_id then
    delete from public.admin_scopes where user_id = new.id and department_id = old.department_id;
  end if;
  if new.department_id is not null then
    insert into public.admin_scopes (user_id, department_id, granted_by)
    values (new.id, new.department_id, auth.uid())
    on conflict (user_id, institute_id, department_id) do nothing;
  end if;
  return null;
end;
$$;

-- Remembers who was faculty, so taking admin rights away does not make them a student.
alter table public.profiles add column role_before_admin public.app_role;

create function public.remember_role_before_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role <> 'ad' then
    new.role_before_admin := null;
  elsif old.role = 'faculty' then
    new.role_before_admin := old.role;
  end if;
  return new;
end;
$$;
revoke all on function public.remember_role_before_admin() from public, anon, authenticated;

create trigger profiles_role_before_admin before update of role on public.profiles
for each row when (old.role is distinct from new.role)
execute function public.remember_role_before_admin();

create trigger profiles_admin_scope after update of role, department_id on public.profiles
for each row when (old.role is distinct from new.role or old.department_id is distinct from new.department_id)
execute function public.sync_admin_scopes();

create function public.log_admin_scope_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.admin_scopes;
begin
  if tg_op = 'DELETE' then
    v_row := old;
  else
    v_row := new;
  end if;
  perform public.log_change(
    case when tg_op = 'INSERT' then 'admin_scope_added' else 'admin_scope_removed' end,
    coalesce(
      (select name from public.departments where id = v_row.department_id),
      (select name from public.institutes where id = v_row.institute_id)
    ),
    null,
    v_row.user_id
  );
  return null;
end;
$$;

create trigger admin_scopes_log after insert or delete on public.admin_scopes
for each row execute function public.log_admin_scope_change();

-- A club event of an institute club belongs to that institute. The old create_event
-- only copies the club's department, so this fills in the institute.
create function public.inherit_club_institute()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select c.institute_id into new.institute_id from public.clubs c where c.id = new.club_id;
  return new;
end;
$$;

create trigger events_inherit_institute before insert on public.events
for each row when (new.club_id is not null and new.department_id is null and new.institute_id is null)
execute function public.inherit_club_institute();

create or replace function public.log_event_helper_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.event_helpers;
  v_action text;
begin
  if tg_op = 'DELETE' then
    v_row := old;
    v_action := 'helper_removed';
  elsif tg_op = 'INSERT' then
    v_row := new;
    v_action := 'helper_added';
  else
    if old.role = new.role and old.is_team_lead = new.is_team_lead then
      return null;
    end if;
    v_row := new;
    v_action := 'helper_role_changed';
  end if;
  perform public.log_change(
    v_action,
    (select title from public.events where id = v_row.event_id),
    v_row.event_id,
    v_row.user_id,
    jsonb_build_object('role', v_row.role, 'team_lead', v_row.is_team_lead)
  );
  return null;
end;
$$;

drop trigger event_helpers_log on public.event_helpers;
create trigger event_helpers_log
after insert or delete or update of role, is_team_lead on public.event_helpers
for each row execute function public.log_event_helper_change();

-- ---------------------------------------------------------------------------
-- 3. Who is what
-- ---------------------------------------------------------------------------
create function public.my_admin_departments()
returns setof smallint
language sql
stable
security definer
set search_path = ''
as $$
  select s.department_id from public.admin_scopes s
  where s.user_id = auth.uid() and s.department_id is not null
  union
  select d.id from public.departments d
  join public.admin_scopes s on s.institute_id = d.institute_id
  where s.user_id = auth.uid();
$$;

create function public.my_admin_institutes()
returns setof smallint
language sql
stable
security definer
set search_path = ''
as $$
  select s.institute_id from public.admin_scopes s
  where s.user_id = auth.uid() and s.institute_id is not null;
$$;

-- Both null means university level: only the global admins match.
create function public.is_scope_admin(p_institute_id smallint, p_department_id smallint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
      or coalesce(p_department_id in (select public.my_admin_departments()), false)
      or coalesce(p_institute_id in (select public.my_admin_institutes()), false);
$$;

-- Also true for the people named as event admin.
create or replace function public.is_event_organizer(p_event_id uuid)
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
      )
      or exists (
        select 1 from public.event_helpers h
        where h.event_id = p_event_id and h.user_id = auth.uid() and h.role = 'event_admin'
      );
$$;

-- Nobody reviews their own request. The Super Admin can, for emergencies.
create function public.can_review_scope(p_institute_id smallint, p_department_id smallint, p_requester_id uuid, p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.my_role() = 'super_admin' then true
    when p_requester_id = auth.uid() then false
    when p_club_id is not null and p_club_id in (select public.my_team_clubs()) then false
    else public.is_scope_admin(p_institute_id, p_department_id)
  end;
$$;

create or replace function public.can_review(p_department_id smallint, p_requester_id uuid, p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_review_scope(null::smallint, p_department_id, p_requester_id, p_club_id);
$$;

-- An event with no club, institute or department is university level: Super Admin only.
create function public.can_review_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select public.can_review_scope(e.institute_id, e.department_id, e.creator_id, e.club_id)
      and (
        coalesce(public.my_role() = 'super_admin', false)
        or (
          num_nonnulls(e.club_id, e.institute_id, e.department_id) > 0
          and not exists (
            select 1 from public.event_helpers h
            where h.event_id = e.id and h.user_id = auth.uid() and h.role = 'event_admin'
          )
          -- Leaving the team first does not make it someone else's event.
          and not exists (
            select 1 from public.change_log l
            where l.target_id = e.id and l.person_id = auth.uid()
              and l.action in ('helper_added', 'helper_removed', 'helper_role_changed')
              and l.details ->> 'role' = 'event_admin'
          )
          and not exists (
            select 1 from public.change_log l
            where l.target_id = e.club_id and l.person_id = auth.uid()
              and l.action = 'team_removed' and l.created_at >= e.created_at
          )
        )
      )
    from public.events e
    -- A draft is private until it is submitted.
    where e.id = p_event_id and e.status <> 'draft'
  ), false);
$$;

create function public.can_see_registrations(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_event_organizer(p_event_id)
      -- A coordinator keeps the list for 7 days after the event (ADR-021).
      or exists (
        select 1 from public.event_helpers h
        join public.events e on e.id = h.event_id
        where h.event_id = p_event_id and h.user_id = auth.uid() and h.role = 'coordinator'
          and e.ends_at > now() - interval '7 days'
      )
      or exists (
        select 1 from public.events e
        where e.id = p_event_id and public.is_scope_admin(e.institute_id, e.department_id)
      );
$$;

create function public.my_roles()
returns table (role text, scope_type text, scope_id text, scope_name text, is_team_lead boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.role::text, 'university'::text, null::text, null::text, false
  from public.profiles p
  where p.id = auth.uid() and p.role in ('admin', 'super_admin')
  union
  select 'admin'::text,
         case when s.department_id is null then 'institute' else 'department' end,
         coalesce(s.department_id, s.institute_id)::text,
         coalesce(d.name, i.name),
         false
  from public.admin_scopes s
  left join public.departments d on d.id = s.department_id
  left join public.institutes i on i.id = s.institute_id
  where s.user_id = auth.uid()
  union
  select 'club_admin'::text, 'club'::text, c.id::text, c.name, false
  from public.clubs c
  where c.id in (select public.my_team_clubs())
  union
  select h.role::text, 'event'::text, e.id::text, e.title, h.is_team_lead
  from public.event_helpers h
  join public.events e on e.id = h.event_id
  where h.user_id = auth.uid() and e.status not in ('completed', 'cancelled')
  union
  -- Whoever creates an event outside a club is its event admin without a row.
  select 'event_admin'::text, 'event'::text, e.id::text, e.title, false
  from public.events e
  where e.creator_id = auth.uid() and e.club_id is null and e.status not in ('completed', 'cancelled')
  order by 1, 4;
$$;

-- ---------------------------------------------------------------------------
-- 4. Adding and removing admins (Super Admin)
-- ---------------------------------------------------------------------------
create function public.grant_admin(p_user_id uuid, p_institute_id smallint default null, p_department_id smallint default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_id bigint;
begin
  if public.my_role() is distinct from 'super_admin' then
    raise exception 'not_super_admin' using errcode = '42501';
  end if;
  if num_nonnulls(p_institute_id, p_department_id) <> 1 then
    raise exception 'scope_required' using errcode = '22023';
  end if;
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;
  if v_profile.verification_status <> 'verified' then
    raise exception 'staff_requires_parul_email' using errcode = '22023';
  end if;

  begin
    insert into public.admin_scopes (user_id, institute_id, department_id, granted_by)
    values (p_user_id, p_institute_id, p_department_id, auth.uid())
    on conflict (user_id, institute_id, department_id) do nothing
    returning id into v_id;
  exception
    when foreign_key_violation then raise exception 'invalid_scope' using errcode = '22023';
  end;
  if v_id is null then
    select s.id into v_id from public.admin_scopes s
    where s.user_id = p_user_id
      and s.institute_id is not distinct from p_institute_id
      and s.department_id is not distinct from p_department_id;
  end if;

  -- An existing approver keeps their row as it is: changing the department would
  -- make the trigger drop the scope they already have.
  if v_profile.role not in ('ad', 'admin', 'super_admin') then
    update public.profiles set role = 'ad', department_id = p_department_id where id = p_user_id;
  end if;
  return v_id;
end;
$$;

create function public.revoke_admin(p_scope_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_profile public.profiles;
begin
  if public.my_role() is distinct from 'super_admin' then
    raise exception 'not_super_admin' using errcode = '42501';
  end if;
  select user_id into v_user from public.admin_scopes where id = p_scope_id;
  if not found then
    return;
  end if;
  select * into v_profile from public.profiles where id = v_user for update;
  delete from public.admin_scopes where id = p_scope_id;

  if v_profile.role <> 'ad' then
    return;
  end if;
  if exists (select 1 from public.admin_scopes where user_id = v_user) then
    -- Move the mirrored department only if the one it shows is gone.
    update public.profiles p
    set department_id = (select min(s.department_id) from public.admin_scopes s where s.user_id = v_user)
    where p.id = v_user
      and not exists (
        select 1 from public.admin_scopes s where s.user_id = v_user and s.department_id = p.department_id
      );
  else
    update public.profiles set role = coalesce(v_profile.role_before_admin, 'student'), department_id = null
    where id = v_user;
    perform public.sync_host_role(v_user);
  end if;
end;
$$;

create function public.list_admins()
returns table (
  scope_id bigint,
  user_id uuid,
  full_name text,
  parul_email text,
  institute_id smallint,
  department_id smallint,
  scope_name text,
  created_at timestamptz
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
    select s.id, p.id, p.full_name, p.parul_email, s.institute_id, s.department_id,
           coalesce(d.name, i.name), s.created_at
    from public.admin_scopes s
    join public.profiles p on p.id = s.user_id
    left join public.departments d on d.id = s.department_id
    left join public.institutes i on i.id = s.institute_id
    order by coalesce(d.name, i.name), p.full_name nulls last;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Clubs and departments
-- ---------------------------------------------------------------------------
create function public.create_club(p jsonb)
returns public.clubs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_institute smallint := nullif(p ->> 'institute_id', '')::smallint;
  v_department smallint := nullif(p ->> 'department_id', '')::smallint;
  v_key text := upper(regexp_replace(coalesce(p ->> 'lead', ''), '\s', '', 'g'));
  v_lead uuid;
  v_club public.clubs;
begin
  if not public.is_scope_admin(v_institute, v_department) then
    raise exception 'not_scope_admin' using errcode = '42501';
  end if;
  select id into v_lead from public.profiles
  where v_key <> '' and onboarded_at is not null
    and (student_id = v_key or upper(staff_mis_id) = v_key or upper(parul_email) = v_key)
  order by student_id = v_key desc nulls last
  limit 1;
  if v_lead is null then
    raise exception 'person_not_found' using errcode = '22023';
  end if;

  begin
    insert into public.clubs (name, description, institute_id, department_id, lead_id, status, decided_by, decided_at)
    values (regexp_replace(trim(coalesce(p ->> 'name', '')), '\s+', ' ', 'g'), coalesce(trim(p ->> 'description'), ''),
            v_institute, v_department, v_lead, 'approved', auth.uid(), now())
    returning * into v_club;
  exception
    when unique_violation then raise exception 'club_name_taken' using errcode = '23505';
    when check_violation or foreign_key_violation then raise exception 'invalid_club' using errcode = '22023';
  end;
  insert into public.club_members (club_id, user_id, is_team) values (v_club.id, v_lead, true);
  perform public.notify(v_lead, 'club_team', 'Your club is on EDGE. Now add your team', v_club.name,
    '/club/' || v_club.id || '/team');
  return v_club;
end;
$$;

-- Same as before, and a scope admin may name a department of their own.
create or replace function public.add_club(p_name text, p_description text, p_lead text, p_department_id smallint default null)
returns public.clubs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := upper(regexp_replace(coalesce(p_lead, ''), '\s', '', 'g'));
  v_department smallint := case
    when public.is_admin() then p_department_id
    when p_department_id in (select public.my_admin_departments()) then p_department_id
    else public.my_department()
  end;
  v_lead uuid;
  v_club public.clubs;
begin
  if not public.is_reviewer() then
    raise exception 'not_reviewer' using errcode = '42501';
  end if;
  if v_department is null then
    raise exception 'club_department_required' using errcode = '22023';
  end if;
  select id into v_lead from public.profiles
  where v_key <> '' and onboarded_at is not null
    and (student_id = v_key or upper(staff_mis_id) = v_key or upper(parul_email) = v_key)
  order by student_id = v_key desc nulls last
  limit 1;
  if v_lead is null then
    raise exception 'person_not_found' using errcode = '22023';
  end if;

  begin
    insert into public.clubs (name, description, department_id, lead_id, status, decided_by, decided_at)
    values (regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), coalesce(trim(p_description), ''),
            v_department, v_lead, 'approved', auth.uid(), now())
    returning * into v_club;
  exception
    when unique_violation then raise exception 'club_name_taken' using errcode = '23505';
    when check_violation or foreign_key_violation then raise exception 'invalid_club' using errcode = '22023';
  end;
  -- Being on the team is what makes the person a host.
  insert into public.club_members (club_id, user_id, is_team) values (v_club.id, v_lead, true);
  perform public.notify(v_lead, 'club_team', 'Your club is on EDGE. Now add your team', v_club.name,
    '/club/' || v_club.id || '/team');
  return v_club;
end;
$$;

create or replace function public.club_people(p_club_id uuid)
returns table (user_id uuid, full_name text, id_ending text, on_team boolean, joined_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    public.is_admin()
    or p_club_id in (select public.my_team_clubs())
    or exists (
      select 1 from public.clubs c
      where c.id = p_club_id and public.is_scope_admin(c.institute_id, c.department_id)
    )
  ) then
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

create or replace function public.set_club_team(p_club_id uuid, p_user_id uuid, p_on_team boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin boolean;
  v_club public.clubs;
  v_now boolean;
  v_size int;
begin
  -- The lock makes two changes at the same moment wait for each other, so the size stays right.
  select * into v_club from public.clubs where id = p_club_id for update;
  v_admin := public.is_scope_admin(v_club.institute_id, v_club.department_id);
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

create or replace function public.add_department(p_institute_id smallint, p_name text)
returns public.departments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_department public.departments;
begin
  if not public.is_scope_admin(p_institute_id, null::smallint) then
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

-- A scope admin needs both ends: where the club is now and where it goes.
create or replace function public.set_club_department(p_club_id uuid, p_department_id smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club public.clubs;
begin
  select * into v_club from public.clubs where id = p_club_id for update;
  if not (
    public.is_admin()
    or (
      public.is_scope_admin(v_club.institute_id, v_club.department_id)
      and public.is_scope_admin(null::smallint, p_department_id)
    )
  ) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if not exists (select 1 from public.departments where id = p_department_id) then
    raise exception 'invalid_department' using errcode = '22023';
  end if;
  update public.clubs set department_id = p_department_id, institute_id = null where id = p_club_id;
  update public.events set department_id = p_department_id, institute_id = null
  where club_id = p_club_id and status in ('draft', 'pending', 'rejected');
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Draft, submit, review
-- ---------------------------------------------------------------------------
-- The client sends its own id, so a retry gets the same draft back.
create function public.create_event_draft(p jsonb)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.app_role := public.my_role();
  v_id uuid := coalesce(nullif(p ->> 'id', '')::uuid, gen_random_uuid());
  v_club_id uuid := nullif(p ->> 'club_id', '')::uuid;
  v_club public.clubs;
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
    select * into v_club from public.clubs where id = v_club_id;
  elsif v_role is null or v_role not in ('faculty', 'ad', 'admin', 'super_admin') then
    raise exception 'not_allowed_to_create_events' using errcode = '42501';
  end if;
  if v_seat_limit is not null and v_seat_limit <= 0 then
    raise exception 'invalid_seat_limit' using errcode = '22023';
  end if;

  begin
    insert into public.events (id, title, description, venue, starts_at, ends_at, department_id, institute_id,
                               club_id, creator_id, creator_role, organizer_name, status, is_verified, seat_limit)
    values (
      v_id,
      trim(p ->> 'title'),
      coalesce(trim(p ->> 'description'), ''),
      trim(p ->> 'venue'),
      (p ->> 'starts_at')::timestamptz,
      (p ->> 'ends_at')::timestamptz,
      case when v_club_id is null then nullif(p ->> 'department_id', '')::smallint else v_club.department_id end,
      case when v_club_id is null then nullif(p ->> 'institute_id', '')::smallint else v_club.institute_id end,
      v_club_id,
      v_uid, v_role,
      coalesce(v_club.name, (select full_name from public.profiles where id = v_uid), ''),
      'draft',
      false,
      v_seat_limit
    )
    on conflict (id) do nothing
    returning * into v_event;
  exception
    when check_violation or not_null_violation or foreign_key_violation then
      raise exception 'invalid_event' using errcode = '22023';
  end;

  if v_event.id is null then
    select * into v_event from public.events where id = v_id and creator_id = v_uid;
    if not found then
      raise exception 'invalid_event' using errcode = '22023';
    end if;
  end if;
  return v_event;
end;
$$;

create function public.submit_event(p_event_id uuid)
returns public.events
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
  if not found then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;
  if v_event.status = 'pending' then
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
  update public.events
  set status = 'pending', is_verified = false, remarks = null, decided_by = null, decided_at = null
  where id = p_event_id
  returning * into v_event;
  return v_event;
end;
$$;

-- Approvers cannot read a waiting event from the table. The check-in secret is left out.
create function public.review_event(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_review_event(p_event_id) then
    raise exception 'not_your_request' using errcode = '42501';
  end if;
  return (select to_jsonb(e) - 'checkin_code' - 'reminded_at' from public.events e where e.id = p_event_id);
end;
$$;

create or replace function public.review_queue()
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
           c.created_at < now() - interval '2 days', coalesce(d.name, i.name)
    from public.clubs c
    join public.profiles p on p.id = c.lead_id
    left join public.departments d on d.id = c.department_id
    left join public.institutes i on i.id = c.institute_id
    where c.status = 'pending' and public.can_review_scope(c.institute_id, c.department_id, c.lead_id, c.id)
    union all
    select 'event'::text, e.id, e.title,
           e.organizer_name || ' · ' || e.venue || ' · ' || to_char(e.starts_at at time zone 'Asia/Kolkata', 'DD Mon HH24:MI'),
           p.full_name, e.created_at, e.created_at < now() - interval '2 days', coalesce(d.name, i.name)
    from public.events e
    join public.profiles p on p.id = e.creator_id
    left join public.departments d on d.id = e.department_id
    left join public.institutes i on i.id = e.institute_id
    where e.status = 'pending' and public.can_review_event(e.id)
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
  v_own boolean;
  v_subject text;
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
    if not public.can_review_scope(v_club.institute_id, v_club.department_id, v_club.lead_id, v_club.id) then
      raise exception 'not_your_request' using errcode = '42501';
    end if;
    v_own := v_club.lead_id = auth.uid();
    v_subject := v_club.name;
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
    if not public.can_review_event(p_id) then
      raise exception 'not_your_request' using errcode = '42501';
    end if;
    v_own := v_event.creator_id = auth.uid()
      or coalesce(v_event.club_id in (select public.my_team_clubs()), false)
      or exists (
        select 1 from public.event_helpers h
        where h.event_id = p_id and h.user_id = auth.uid() and h.role = 'event_admin'
      );
    v_subject := v_event.title;
    update public.events
    set status = case when p_approve then 'published' else 'rejected' end::public.event_status,
        is_verified = p_approve,
        remarks = nullif(trim(p_remarks), ''), decided_by = auth.uid(), decided_at = now()
    where id = p_id;
  else
    raise exception 'invalid_request_kind' using errcode = '22023';
  end if;

  -- Only the Super Admin gets this far with a request of their own.
  if p_approve and v_own then
    perform public.log_change('self_approved', v_subject, p_id, auth.uid());
  end if;
end;
$$;

-- Department admins first, then institute admins, then the global admins.
create or replace function public.alert_reviewers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(new);
  v_department smallint := (v_row ->> 'department_id')::smallint;
  v_institute smallint := (v_row ->> 'institute_id')::smallint;
  v_requester uuid := coalesce(v_row ->> 'lead_id', v_row ->> 'creator_id')::uuid;
  v_club uuid := (v_row ->> 'club_id')::uuid;
  v_university boolean := tg_table_name = 'events' and num_nonnulls(v_club, v_institute, v_department) = 0;
begin
  if v_institute is null and v_department is not null then
    select institute_id into v_institute from public.departments where id = v_department;
  end if;

  insert into public.notifications (user_id, kind, title, body, link)
  with candidates as (
    select s.user_id as id, 1 as tier from public.admin_scopes s where s.department_id = v_department
    union all
    select s.user_id, 2 from public.admin_scopes s where s.institute_id = v_institute
    union all
    select p.id, 3 from public.profiles p
    where p.role = 'super_admin' or (p.role = 'admin' and not v_university)
  ),
  people as (
    select c.id, c.tier from candidates c
    where c.id <> v_requester
      and not exists (select 1 from public.club_members m where m.club_id = v_club and m.user_id = c.id and m.is_team)
      and not exists (select 1 from public.event_helpers h where h.event_id = new.id and h.user_id = c.id and h.role = 'event_admin')
  )
  select p.id, 'request', case when tg_table_name = 'clubs' then 'New club to review' else 'New event to review' end,
         coalesce(v_row ->> 'name', v_row ->> 'title'), '/manage'
  from people p
  where p.tier = (select min(tier) from people);
  return null;
end;
$$;

drop policy "approved clubs are visible" on public.clubs;
create policy "approved clubs are visible"
  on public.clubs for select to authenticated
  using (
    status = 'approved' or lead_id = (select auth.uid())
    or public.can_review_scope(institute_id, department_id, lead_id, id)
  );

-- ---------------------------------------------------------------------------
-- 7. Edit and cancel
-- ---------------------------------------------------------------------------
-- Same as before, except that any event that went through approval goes back for
-- approval when its name, place or time changes.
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

  v_reapprove := (v_event.club_id is not null or v_event.decided_at is not null)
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

-- A draft was never shown to anyone, so it is removed, not marked cancelled.
create or replace function public.cancel_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  delete from public.events where id = p_event_id and status = 'draft' returning title into v_title;
  if found then
    perform public.log_change('event_draft_deleted', v_title, p_event_id, null);
    return;
  end if;
  update public.events set status = 'cancelled'
  where id = p_event_id and status in ('pending', 'published');
  if not found then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Event team, registrations and check-in
-- ---------------------------------------------------------------------------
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
  if not public.can_see_registrations(p_event_id) then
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

-- A volunteer sees name and photo only. The keys stay, for the app already in use.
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
  v_full := public.can_see_registrations(p_event_id);

  return jsonb_build_object(
    'status', case when v_attendance_id is null then 'already' else 'ok' end,
    'full_name', v_profile.full_name,
    'student_id', case when v_full then v_profile.student_id end,
    'verification_status', case when v_full then v_profile.verification_status end,
    'avatar_url', v_profile.avatar_url
  );
end;
$$;

-- The old helper screen lists coordinators and volunteers, not event admins.
create or replace function public.event_helpers_list(p_event_id uuid)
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
    where h.event_id = p_event_id and h.role <> 'event_admin'
    order by h.created_at, p.full_name nulls last;
end;
$$;

create or replace function public.add_event_helper(p_event_id uuid, p_student_id text)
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

  -- Lock the event row so concurrent adds cannot exceed the helper limit.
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

  select count(*)::int into v_count from public.event_helpers
  where event_id = p_event_id and role <> 'event_admin';
  if v_count >= v_event.helper_limit then
    raise exception 'helper_limit_reached' using errcode = '22023';
  end if;

  insert into public.event_helpers (event_id, user_id, added_by)
  values (p_event_id, v_helper.id, v_uid)
  on conflict (event_id, user_id) do nothing;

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

create function public.event_team(p_event_id uuid)
returns table (
  user_id uuid,
  full_name text,
  avatar_url text,
  id_ending text,
  role public.event_role,
  is_team_lead boolean,
  added_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    public.is_event_organizer(p_event_id)
    or exists (
      select 1 from public.events e
      where e.id = p_event_id and public.is_scope_admin(e.institute_id, e.department_id)
    )
  ) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, p.avatar_url, right(coalesce(p.student_id, p.staff_mis_id), 4),
           h.role, h.is_team_lead, h.created_at
    from public.event_helpers h
    join public.profiles p on p.id = h.user_id
    where h.event_id = p_event_id
    order by h.role, h.created_at, p.full_name nulls last;
end;
$$;

create function public.set_event_role(p_event_id uuid, p_person text, p_role public.event_role, p_is_team_lead boolean default false)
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

  select * into v_old from public.event_helpers where event_id = p_event_id and user_id = v_person.id;
  v_had := found;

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

create function public.set_event_helper_limit(p_event_id uuid, p_limit smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  select * into v_event from public.events where id = p_event_id for update;
  if not found or not public.is_scope_admin(v_event.institute_id, v_event.department_id) then
    raise exception 'not_scope_admin' using errcode = '42501';
  end if;
  if p_limit is null or p_limit not between 10 and 200 then
    raise exception 'invalid_helper_limit' using errcode = '22023';
  end if;
  if p_limit < (select count(*) from public.event_helpers where event_id = p_event_id and role <> 'event_admin') then
    raise exception 'helper_limit_below_count' using errcode = '22023';
  end if;
  if p_limit = v_event.helper_limit then
    return;
  end if;
  update public.events set helper_limit = p_limit where id = p_event_id;
  perform public.log_change('helper_limit_changed', v_event.title, p_event_id, null,
    jsonb_build_object('from', v_event.helper_limit, 'to', p_limit));
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Grants + RLS
-- Functions replaced above with the same signature keep the grants they had.
-- ---------------------------------------------------------------------------
alter table public.admin_scopes enable row level security;
revoke all on public.admin_scopes from anon, authenticated;
revoke all on sequence public.admin_scopes_id_seq from public, anon, authenticated;
grant select on public.admin_scopes to authenticated;
grant all on public.admin_scopes to service_role;

create policy "admins see their own scopes and the super admin sees all"
  on public.admin_scopes for select to authenticated
  using (user_id = (select auth.uid()) or (select public.my_role()) = 'super_admin');

revoke all on function public.sync_admin_scopes() from public, anon, authenticated;
revoke all on function public.log_admin_scope_change() from public, anon, authenticated;
revoke all on function public.inherit_club_institute() from public, anon, authenticated;
revoke all on function public.log_event_helper_change() from public, anon, authenticated;
revoke all on function public.alert_reviewers() from public, anon, authenticated;

revoke all on function public.my_admin_departments() from public, anon;
grant execute on function public.my_admin_departments() to authenticated;
revoke all on function public.my_admin_institutes() from public, anon;
grant execute on function public.my_admin_institutes() to authenticated;
revoke all on function public.is_scope_admin(smallint, smallint) from public, anon;
grant execute on function public.is_scope_admin(smallint, smallint) to authenticated;
revoke all on function public.can_review_scope(smallint, smallint, uuid, uuid) from public, anon;
grant execute on function public.can_review_scope(smallint, smallint, uuid, uuid) to authenticated;
revoke all on function public.can_review_event(uuid) from public, anon;
grant execute on function public.can_review_event(uuid) to authenticated;
revoke all on function public.can_see_registrations(uuid) from public, anon;
grant execute on function public.can_see_registrations(uuid) to authenticated;
revoke all on function public.my_roles() from public, anon;
grant execute on function public.my_roles() to authenticated;
revoke all on function public.grant_admin(uuid, smallint, smallint) from public, anon;
grant execute on function public.grant_admin(uuid, smallint, smallint) to authenticated;
revoke all on function public.revoke_admin(bigint) from public, anon;
grant execute on function public.revoke_admin(bigint) to authenticated;
revoke all on function public.list_admins() from public, anon;
grant execute on function public.list_admins() to authenticated;
revoke all on function public.create_club(jsonb) from public, anon;
grant execute on function public.create_club(jsonb) to authenticated;
revoke all on function public.create_event_draft(jsonb) from public, anon;
grant execute on function public.create_event_draft(jsonb) to authenticated;
revoke all on function public.submit_event(uuid) from public, anon;
grant execute on function public.submit_event(uuid) to authenticated;
revoke all on function public.review_event(uuid) from public, anon;
grant execute on function public.review_event(uuid) to authenticated;
revoke all on function public.event_team(uuid) from public, anon;
grant execute on function public.event_team(uuid) to authenticated;
revoke all on function public.set_event_role(uuid, text, public.event_role, boolean) from public, anon;
grant execute on function public.set_event_role(uuid, text, public.event_role, boolean) to authenticated;
revoke all on function public.set_event_helper_limit(uuid, smallint) from public, anon;
grant execute on function public.set_event_helper_limit(uuid, smallint) to authenticated;

-- An old admin no longer reviews university-level events, so they are not counted for them.
create or replace function public.remind_overdue_requests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_late timestamptz := now() - interval '2 days';
  v_clubs int := (select count(*) from public.clubs where status = 'pending' and created_at < v_late);
  v_events int := (select count(*) from public.events where status = 'pending' and created_at < v_late);
  v_university int := (select count(*) from public.events
    where status = 'pending' and created_at < v_late
      and num_nonnulls(club_id, institute_id, department_id) = 0);
begin
  insert into public.notifications (user_id, kind, title, body, link)
  select p.id, 'request', 'Requests waiting more than 2 days',
         (v_clubs + v_events - case when p.role = 'admin' then v_university else 0 end) || ' to review', '/manage'
  from public.profiles p
  where p.role in ('admin', 'super_admin')
    and v_clubs + v_events - case when p.role = 'admin' then v_university else 0 end > 0;
  return v_clubs + v_events;
end;
$$;

create or replace function public.set_role(p_user_id uuid, p_role public.app_role, p_department_id smallint default null)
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
  -- An institute Admin was granted by the Super Admin, so only they change that person's role.
  if v_me <> 'super_admin' and exists (
    select 1 from public.admin_scopes where user_id = p_user_id and institute_id is not null
  ) then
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
