-- T32 (#49): Admin tools (free/fix a student ID with change log reason)
-- and self-serve account deletion (`auth.uid()` only).

-- ---------------------------------------------------------------------------
-- 1. admin_update_student_id: Admin frees (NULL) or corrects a student ID.
--    Always logs the reason in public.change_log (storing only last 4 chars).
-- ---------------------------------------------------------------------------
create function public.admin_update_student_id(
  p_user_id uuid,
  p_student_id text default null,
  p_reason text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.app_role := public.my_role();
  v_target public.profiles;
  v_updated public.profiles;
  v_reason text := trim(coalesce(p_reason, ''));
  v_next text := upper(regexp_replace(coalesce(p_student_id, ''), '\s', '', 'g'));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_me is null or v_me not in ('admin', 'super_admin') then
    raise exception 'not_admin' using errcode = '42501';
  end if;

  select * into v_target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;
  if v_target.role = 'super_admin' or (v_target.role = 'admin' and v_me <> 'super_admin') then
    raise exception 'not_allowed_to_set_role' using errcode = '42501';
  end if;

  if length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  if v_next = '' then
    if v_target.student_id is null then
      raise exception 'student_id_already_free' using errcode = '22023';
    end if;
    -- Clearing a non-staff student's ID must also clear onboarded_at to satisfy
    -- profiles_onboarded_requires_fields and send them back through onboarding.
    update public.profiles
    set student_id = null,
        onboarded_at = case when is_staff then onboarded_at else null end
    where id = p_user_id
    returning * into v_updated;
  else
    if v_next !~ '^([0-9]{2}[A-Z]{2,5}[0-9]{3,8}|[0-9]{10,15})$' then
      raise exception 'invalid_student_id' using errcode = '22023';
    end if;
    if left(v_next, 2)::int > (extract(year from now())::int % 100) then
      raise exception 'invalid_student_id_year' using errcode = '22023';
    end if;
    if v_next = v_target.student_id then
      raise exception 'student_id_unchanged' using errcode = '22023';
    end if;
    if exists (select 1 from public.profiles where student_id = v_next and id <> p_user_id) then
      raise exception 'student_id_taken' using errcode = '23505';
    end if;

    begin
      update public.profiles
      set student_id = v_next
      where id = p_user_id
      returning * into v_updated;
    exception when unique_violation then
      raise exception 'student_id_taken' using errcode = '23505';
    end;
  end if;

  perform public.log_change(
    'student_id_changed',
    null,
    null,
    p_user_id,
    jsonb_strip_nulls(jsonb_build_object(
      'freed', (v_next = ''),
      'from_ending', right(v_target.student_id, 4),
      'to_ending', nullif(right(v_next, 4), ''),
      'remarks', v_reason
    ))
  );

  return v_updated;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. delete_my_account: deletes the signed-in caller (`auth.uid()` only).
--    Blocks Super Admin and accounts owning events, clubs, or scans.
--    Promotes upcoming waitlisted students before deleting registrations.
-- ---------------------------------------------------------------------------
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_event_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if found then
    if v_profile.role = 'super_admin' then
      raise exception 'cannot_delete_super_admin' using errcode = '42501';
    end if;

    if exists (
      select 1 from public.events
      where creator_id = v_uid or completed_by = v_uid or decided_by = v_uid
    ) or exists (
      select 1 from public.clubs
      where lead_id = v_uid or advisor_id = v_uid or decided_by = v_uid
    ) or exists (
      select 1 from public.attendance
      where scanned_by = v_uid
    ) then
      raise exception 'cannot_delete_account_with_records' using errcode = '22023';
    end if;

    for v_event_id in
      select e.id
      from public.events e
      join public.registrations r on r.event_id = e.id
      where r.user_id = v_uid
        and r.status = 'registered'
        and e.status = 'published'
        and e.starts_at > now()
      order by e.id
      for update of e
    loop
      delete from public.registrations
      where event_id = v_event_id and user_id = v_uid;
      perform public.promote_waitlist(v_event_id);
    end loop;
  end if;

  -- auth.users cascades to public.profiles -> registrations -> attendance -> certificates,
  -- club_members, and notifications. change_log has no FK so audit entries stay without names.
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.admin_update_student_id(uuid, text, text) from public, anon;
grant execute on function public.admin_update_student_id(uuid, text, text) to authenticated;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
