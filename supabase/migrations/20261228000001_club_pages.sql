-- T40 (ADR-016): a page for every club, and clubs are added by staff.
--   A student who wants a club meets the approver in person. The approver, or an
--   Admin, then adds it here. The request form is gone from the app.
--   Requests that were already sent can still be decided in the approval queue.

drop function public.request_club(text, text, smallint);

-- p_lead is the student's ID, or the Parul email or MIS ID of anyone else. That
-- person is the first one on the team. An approver adds clubs to their own department only.
create function public.add_club(p_name text, p_description text, p_lead text, p_department_id smallint default null)
returns public.clubs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := upper(regexp_replace(coalesce(p_lead, ''), '\s', '', 'g'));
  v_department smallint := case when public.is_admin() then p_department_id else public.my_department() end;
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

-- What a club has already run, with how many people came. Only the number: who came stays private.
create function public.club_past_events(p_club_id uuid)
returns table (id uuid, title text, starts_at timestamptz, came integer)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.title, e.starts_at,
         (select count(*)::int from public.attendance a
          join public.registrations r on r.id = a.registration_id
          where r.event_id = e.id)
  from public.events e
  join public.clubs c on c.id = e.club_id and c.status = 'approved'
  where e.club_id = p_club_id
    and (e.status = 'completed' or (e.status = 'published' and e.ends_at < now()))
  order by e.starts_at desc
  limit 20;
$$;

-- A club that staff add was never requested, so the change log says "added".
create or replace function public.log_club_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_change(case when new.status = 'approved' then 'club_added' else 'club_requested' end, new.name, new.id, null);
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

-- Grants. No new table, so no new row level security policy.
revoke all on function public.add_club(text, text, text, smallint) from public, anon;
grant execute on function public.add_club(text, text, text, smallint) to authenticated;
revoke all on function public.club_past_events(uuid) from public, anon;
grant execute on function public.club_past_events(uuid) to authenticated;
revoke all on function public.log_club_change() from public, anon, authenticated;
