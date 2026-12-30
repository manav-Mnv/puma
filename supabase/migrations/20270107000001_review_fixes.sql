-- Review fixes for T47 to T49. Function bodies are the latest definitions with the named change.
-- Signatures and return types are unchanged, so existing grants stay and the old app keeps working.

-- ---------------------------------------------------------------------------
-- 1. Approvers can read what they approve; question changes after approval are recorded.
-- ---------------------------------------------------------------------------
create policy "approvers see questions"
  on public.event_questions for select to authenticated
  using (archived_at is null and public.can_review_event(event_id));

create policy "approvers see days"
  on public.event_days for select to authenticated
  using (public.can_review_event(event_id));

create or replace function public.review_event(p_event_id uuid)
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
  return (
    select to_jsonb(e) - 'checkin_code' - 'reminded_at' || jsonb_build_object(
      'questions', coalesce((select jsonb_agg(to_jsonb(q) - 'archived_at' order by q.position)
                             from public.event_questions q
                             where q.event_id = e.id and q.archived_at is null), '[]'::jsonb),
      'days', coalesce((select jsonb_agg(to_jsonb(d) order by d.day_no)
                        from public.event_days d where d.event_id = e.id), '[]'::jsonb))
    from public.events e where e.id = p_event_id
  );
end;
$$;

create or replace function public.set_event_questions(p_event_id uuid, p_questions jsonb)
returns setof public.event_questions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_item jsonb;
  v_position bigint;
  v_id uuid;
  v_kind public.question_kind;
  v_old public.event_questions;
  v_kept uuid[] := '{}';
  v_added boolean := false;
  v_label text;
  v_options jsonb;
  v_copy uuid;
  v_before jsonb;
  v_after jsonb;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  -- Same lock as registering, so nobody answers while the list changes.
  select * into v_event from public.events where id = p_event_id for update;
  if not found or not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  if v_event.status in ('completed', 'cancelled') then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;
  if jsonb_typeof(p_questions) is distinct from 'array' then
    raise exception 'invalid_questions' using errcode = '22023';
  end if;
  if jsonb_array_length(p_questions) > 30 then
    raise exception 'invalid_questions' using errcode = '22023';
  end if;

  select jsonb_agg(to_jsonb(q) - 'created_at' order by q.position, q.id) into v_before
  from public.event_questions q where q.event_id = p_event_id and q.archived_at is null;

  for v_item, v_position in
    select x, n from jsonb_array_elements(p_questions) with ordinality as t(x, n)
  loop
    begin
      v_id := coalesce((v_item ->> 'id')::uuid, gen_random_uuid());
      v_kind := (v_item ->> 'kind')::public.question_kind;
      if v_id = any (v_kept) then
        raise exception 'invalid_questions' using errcode = '22023';
      end if;
      v_kept := v_kept || v_id;

      -- Answers are matched as text, so every choice must be its own non-blank text.
      if v_kind in ('single_choice', 'multiple_choice')
         and jsonb_typeof(v_item -> 'options') = 'array'
         and (select count(*) filter (where jsonb_typeof(o) = 'string'
                        and trim(o #>> '{}') <> '' and length(o #>> '{}') <= 100) <> count(*)
                     or count(distinct o) <> count(*)
              from jsonb_array_elements(v_item -> 'options') o) then
        raise exception 'invalid_questions' using errcode = '22023';
      end if;

      select * into v_old from public.event_questions where id = v_id;
      if found then
        if v_old.event_id <> p_event_id then
          raise exception 'invalid_questions' using errcode = '22023';
        end if;
        -- People answered the old wording. Keep their answers on an archived copy
        -- and ask again under the client's id.
        v_label := trim(v_item ->> 'label');
        v_options := case when v_kind in ('single_choice', 'multiple_choice') then v_item -> 'options' end;
        if (v_old.kind <> v_kind
            or v_old.label is distinct from v_label
            -- Order of choices does not matter.
            or (v_old.options is null) <> (v_options is null)
            or not coalesce(v_old.options @> v_options and v_options @> v_old.options, true))
           and exists (select 1 from public.event_answers where question_id = v_id) then
          insert into public.event_questions (event_id, position, kind, label, help, options, required, archived_at)
          values (p_event_id, v_old.position, v_old.kind, v_old.label, v_old.help, v_old.options, v_old.required, now())
          returning id into v_copy;
          update public.event_answers set question_id = v_copy where question_id = v_id;
          v_added := true;
        end if;
      else
        v_added := true;
      end if;

      insert into public.event_questions (id, event_id, position, kind, label, help, options, required)
      values (
        v_id, p_event_id, v_position, v_kind,
        trim(v_item ->> 'label'),
        nullif(trim(v_item ->> 'help'), ''),
        case when v_kind in ('single_choice', 'multiple_choice') then v_item -> 'options' end,
        coalesce((v_item ->> 'required')::boolean, false)
      )
      on conflict (id) do update
        set position = excluded.position,
            kind = excluded.kind,
            label = excluded.label,
            help = excluded.help,
            options = excluded.options,
            required = excluded.required,
            archived_at = null
        where public.event_questions.event_id = excluded.event_id;
    exception
      when invalid_text_representation or check_violation or not_null_violation then
        raise exception 'invalid_questions' using errcode = '22023';
    end;
  end loop;

  update public.event_questions q set archived_at = now()
  where q.event_id = p_event_id and q.id <> all (v_kept) and q.archived_at is null
    and exists (select 1 from public.event_answers a where a.question_id = q.id);
  delete from public.event_questions q
  where q.event_id = p_event_id and q.id <> all (v_kept)
    and not exists (select 1 from public.event_answers a where a.question_id = q.id);

  select jsonb_agg(to_jsonb(q) - 'created_at' order by q.position, q.id) into v_after
  from public.event_questions q where q.event_id = p_event_id and q.archived_at is null;
  -- The event stays published; whoever approved it is told.
  if v_before is distinct from v_after and v_event.status = 'published' and v_event.decided_at is not null then
    perform public.log_change('questions_changed', v_event.title, p_event_id, null);
    if v_event.decided_by is not null then
      perform public.notify(v_event.decided_by, 'questions_changed', 'Questions changed',
        v_event.title || ' changed its questions after you approved it.', '/event/' || p_event_id);
    end if;
  end if;

  if v_added and v_event.status = 'published' and v_event.ends_at > now() then
    perform public.notify(r.user_id, 'event_questions', 'New question',
      v_event.title || ' has a new question for you.', '/event/' || p_event_id)
    from public.registrations r
    where r.event_id = p_event_id and r.status in ('registered', 'waiting');
  end if;

  return query
    select * from public.event_questions q
    where q.event_id = p_event_id and q.archived_at is null
    order by q.position;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Only events approved through review earn points.
-- ---------------------------------------------------------------------------
-- No client grant: only the trigger below sets it.
alter table public.events add column approved_by_review boolean not null default false;

-- Events that were live before this rule still count.
update public.events set approved_by_review = true where status in ('published', 'completed');

create function public.events_mark_reviewed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending' and new.status = 'published' and new.decided_by is not null then
    new.approved_by_review := true;
  elsif new.status in ('draft', 'pending', 'rejected') then
    new.approved_by_review := false;
  end if;
  return new;
end;
$$;
revoke all on function public.events_mark_reviewed() from public, anon, authenticated;

create trigger events_mark_reviewed before update of status on public.events
for each row when (old.status is distinct from new.status)
execute function public.events_mark_reviewed();

create or replace function public.award_event_points(p_event_id uuid)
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
         p.batch,
         p.institute_id,
         p.home_department_id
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
    and e.approved_by_review
    and d.days > 0
    and p.student_id is not null
    and not p.is_staff
    and not p.is_guest
  on conflict (event_id, user_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. A started event can still be edited when its start time does not change.
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 4. Someone who scanned a day keeps their account, like someone who scanned attendance.
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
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
    ) or exists (
      select 1 from public.attendance_days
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

-- ---------------------------------------------------------------------------
-- 5. An old award only takes a department of its own institute.
-- ---------------------------------------------------------------------------
create or replace function public.profiles_fill_awards()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.point_awards
  set batch = coalesce(batch, new.batch),
      department_id = coalesce(department_id, (
        select d.id from public.departments d
        where d.id = new.home_department_id and d.institute_id = point_awards.institute_id))
  where user_id = new.id and (batch is null or department_id is null);
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. A required answer cannot be cleared.
-- ---------------------------------------------------------------------------
create or replace function public.save_answers(p_registration_id uuid, p_event_id uuid, p_answers jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_value jsonb;
  v_question uuid;
  v_asked public.event_questions;
  v_clears boolean;
begin
  if p_answers is null then
    return;
  end if;
  if jsonb_typeof(p_answers) <> 'object' then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;

  for v_key, v_value in select key, value from jsonb_each(p_answers) loop
    begin
      v_question := v_key::uuid;
    exception when invalid_text_representation then
      raise exception 'invalid_answer' using errcode = '22023';
    end;
    select * into v_asked from public.event_questions
    where id = v_question and event_id = p_event_id and archived_at is null;
    if not found then
      raise exception 'invalid_answer' using errcode = '22023';
    end if;

    v_clears := jsonb_typeof(v_value) = 'null' or v_value = '[]'::jsonb
      or (jsonb_typeof(v_value) = 'string' and trim(v_value #>> '{}') = '');
    -- A required answer can be changed, never taken away (an unticked box takes it away).
    if v_asked.required
       and (v_clears or (v_asked.kind = 'checkbox' and v_value = 'false'::jsonb))
       and exists (select 1 from public.event_answers a
                   where a.registration_id = p_registration_id and a.question_id = v_question
                     and (v_asked.kind <> 'checkbox' or a.value = 'true'::jsonb)) then
      raise exception 'answers_required' using errcode = '22023';
    end if;

    if v_clears then
      delete from public.event_answers
      where registration_id = p_registration_id and question_id = v_question;
    else
      insert into public.event_answers (registration_id, question_id, value)
      values (p_registration_id, v_question, v_value)
      on conflict (registration_id, question_id) do update
        set value = excluded.value, answered_at = now()
        where public.event_answers.value is distinct from excluded.value;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Faculty who were admins before roles were remembered go back to faculty.
-- ---------------------------------------------------------------------------
-- Uses the last change into the admin role. Staff with no such record are faculty.
update public.profiles p set role_before_admin = 'faculty'
where p.role = 'ad' and p.role_before_admin is null
  and coalesce(
    (select l.details ->> 'from' = 'faculty' from public.change_log l
     where l.action = 'role_changed' and l.person_id = p.id
       and l.details ->> 'to' = 'ad' and l.details ->> 'from' <> 'ad'
     order by l.id desc limit 1),
    p.is_staff);
