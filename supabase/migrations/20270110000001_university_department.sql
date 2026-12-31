-- T62 (ADR-024, ADR-025): a department may sit directly under the university, a club's team adds
-- members by number, and a club is run by 2 to 8 people.
-- No new tables, so no new RLS policies. Existing policies and table grants are unchanged.

-- ---------------------------------------------------------------------------
-- 1. Departments without an institute
--    Every other function compares institute_id with "=" or "in", so an empty one matches no
--    institute admin. The department's own admins, and the university-wide admins, match as usual.
--    Sign-up never offers it as a home department: a student belongs to an institute.
-- ---------------------------------------------------------------------------
alter table public.departments
  alter column institute_id drop not null,
  drop constraint departments_institute_id_name_key,
  add constraint departments_institute_id_name_key unique nulls not distinct (institute_id, name);

comment on column public.departments.institute_id is 'Empty means directly under the university (ADR-024)';

-- Same as before, and no institute means a university department. is_scope_admin(null, null)
-- is true for university-wide admins only.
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
  if length(v_name) not between 2 and 80
     or (p_institute_id is not null and not exists (select 1 from public.institutes where id = p_institute_id)) then
    raise exception 'invalid_department' using errcode = '22023';
  end if;
  select * into v_department from public.departments
  where institute_id is not distinct from p_institute_id and lower(name) = lower(v_name);
  if not found then
    insert into public.departments (institute_id, name) values (p_institute_id, v_name)
    on conflict (institute_id, name) do nothing
    returning * into v_department;
    -- Someone else added it at the same moment.
    if not found then
      select * into v_department from public.departments
      where institute_id is not distinct from p_institute_id and name = v_name;
    end if;
  end if;
  return v_department;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. A club team has 2 to 8 people, and an admin cannot empty it
-- ---------------------------------------------------------------------------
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
  if p_on_team and v_size >= 8 then
    raise exception 'club_team_full' using errcode = '22023';
  end if;
  -- An admin may go down to one while handing the club over.
  if not p_on_team and v_size <= (case when v_admin then 1 else 2 end) then
    raise exception 'club_team_too_small' using errcode = '22023';
  end if;

  update public.club_members set is_team = p_on_team where club_id = p_club_id and user_id = p_user_id;
  perform public.notify(p_user_id, 'club_team',
    case when p_on_team then 'You’re on a club team' else 'You’re no longer on a club team' end,
    v_club.name, '/clubs');
end;
$$;

-- Anyone can be put on a team, so anyone but the lead may leave a small one. The lead keeps it at two.
create or replace function public.leave_club(p_club_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.clubs where id = p_club_id for update;
  if p_club_id in (select public.my_team_clubs())
     and exists (select 1 from public.clubs where id = p_club_id and lead_id = auth.uid())
     and (select count(*) from public.club_members where club_id = p_club_id and is_team) <= 2 then
    raise exception 'club_team_too_small' using errcode = '22023';
  end if;
  delete from public.club_members where club_id = p_club_id and user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Club members by number
-- ---------------------------------------------------------------------------
-- Only a whole student or staff number finds someone, so nobody can browse people. Each added
-- person is told and the change log keeps who added them. A club's team adds at most 50 people
-- in 24 hours, so numbers cannot be tried one by one to collect names.
create function public.add_club_member(p_club_id uuid, p_number text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin boolean;
  v_club public.clubs;
  v_key text := upper(regexp_replace(coalesce(p_number, ''), '\s', '', 'g'));
  v_person public.profiles;
  v_new boolean;
begin
  -- The same lock as set_club_team, remove_club_member and leave_club. It also keeps the count below right.
  select * into v_club from public.clubs where id = p_club_id for update;
  v_admin := public.is_scope_admin(v_club.institute_id, v_club.department_id);
  if not (v_admin or p_club_id in (select public.my_team_clubs())) then
    raise exception 'not_club_team' using errcode = '42501';
  end if;
  if v_club.status is distinct from 'approved' then
    raise exception 'club_not_open' using errcode = '22023';
  end if;

  -- Before the number is looked up, so a refused call says nothing about it.
  if not v_admin and (
    select count(*) from public.change_log
    where target_id = p_club_id and action = 'club_member_added' and created_at > now() - interval '24 hours'
  ) >= 50 then
    raise exception 'club_add_limit' using errcode = '22023';
  end if;

  select * into v_person from public.profiles
  where v_key <> '' and onboarded_at is not null
    and (student_id = v_key or upper(staff_mis_id) = v_key)
  order by student_id = v_key desc nulls last
  limit 1;
  if not found then
    raise exception 'person_not_found' using errcode = '22023';
  end if;
  -- Anyone can type an unused student ID, so the number must belong to staff or a verified student (ADR-022).
  if public.is_unverified_outsider(v_person.id) then
    raise exception 'person_not_verified' using errcode = '22023';
  end if;

  insert into public.club_members (club_id, user_id) values (p_club_id, v_person.id)
  on conflict (club_id, user_id) do nothing;
  v_new := found;
  if v_new then
    perform public.log_change('club_member_added', v_club.name, p_club_id, v_person.id);
    perform public.notify(v_person.id, 'club_member', 'You were added to a club', v_club.name, '/club/' || p_club_id);
  end if;

  return jsonb_build_object(
    'user_id', v_person.id,
    'full_name', v_person.full_name,
    'id_ending', right(coalesce(v_person.student_id, v_person.staff_mis_id), 4),
    'already', not v_new
  );
end;
$$;

create function public.remove_club_member(p_club_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin boolean;
  v_club public.clubs;
  v_on_team boolean;
begin
  -- The same lock as set_club_team and leave_club, so the team size stays right.
  select * into v_club from public.clubs where id = p_club_id for update;
  v_admin := public.is_scope_admin(v_club.institute_id, v_club.department_id);
  if not (v_admin or p_club_id in (select public.my_team_clubs())) then
    raise exception 'not_club_team' using errcode = '42501';
  end if;
  if v_club.status is distinct from 'approved' then
    raise exception 'club_not_open' using errcode = '22023';
  end if;
  select is_team into v_on_team from public.club_members where club_id = p_club_id and user_id = p_user_id;
  if v_on_team is null then
    raise exception 'not_club_member' using errcode = '22023';
  end if;
  if p_user_id = v_club.lead_id then
    raise exception 'club_lead_stays' using errcode = '22023';
  end if;
  if v_on_team and (select count(*) from public.club_members where club_id = p_club_id and is_team)
                   <= (case when v_admin then 1 else 2 end) then
    raise exception 'club_team_too_small' using errcode = '22023';
  end if;

  -- The club_members_team trigger takes the host role away from a team member.
  delete from public.club_members where club_id = p_club_id and user_id = p_user_id;
  perform public.log_change('club_member_removed', v_club.name, p_club_id, p_user_id);
  perform public.notify(p_user_id, 'club_member', 'You’re no longer in a club', v_club.name, '/clubs');
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Function permissions
-- ---------------------------------------------------------------------------
revoke all on function public.add_department(smallint, text) from public, anon;
grant execute on function public.add_department(smallint, text) to authenticated;
revoke all on function public.set_club_team(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_club_team(uuid, uuid, boolean) to authenticated;
revoke all on function public.leave_club(uuid) from public, anon;
grant execute on function public.leave_club(uuid) to authenticated;
revoke all on function public.add_club_member(uuid, text) from public, anon;
grant execute on function public.add_club_member(uuid, text) to authenticated;
revoke all on function public.remove_club_member(uuid, uuid) from public, anon;
grant execute on function public.remove_club_member(uuid, uuid) to authenticated;
