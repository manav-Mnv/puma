-- T59d: door and certificates, database clean-up.

-- ---------------------------------------------------------------------------
-- 1. The old create_event published anywhere for faculty and admins, against
--    ADR-023. Screens use create_event_draft and submit_event.
-- ---------------------------------------------------------------------------
drop function if exists public.create_event(jsonb);

-- ---------------------------------------------------------------------------
-- 2. A change of questions is also logged on an event published in the own area.
-- ---------------------------------------------------------------------------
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
  -- The event stays published; whoever approved it is told. An own-area publish has no approver.
  if v_before is distinct from v_after and v_event.status = 'published'
     and (v_event.decided_at is not null
       or exists (select 1 from public.change_log l
                  where l.target_id = p_event_id and l.action = 'event_published_own_area')) then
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

revoke all on function public.set_event_questions(uuid, jsonb) from public, anon;
grant execute on function public.set_event_questions(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Email, course, year and verification only for those who may list registrations.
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
declare
  v_full boolean;
begin
  if not public.can_see_registrations(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  -- Coordinators get names, numbers and arrival only.
  v_full := public.can_list_registrations(p_event_id);
  return query
    select p.full_name, coalesce(p.student_id, p.staff_mis_id), case when v_full then p.parul_email end,
           case when v_full then p.verification_status::text end,
           case when v_full then p.course end,
           case when v_full then p.year end,
           r.created_at, a.checked_in_at, a.mode::text
    from public.registrations r
    join public.profiles p on p.id = r.user_id
    left join public.attendance a on a.registration_id = r.id
    where r.event_id = p_event_id and r.status = 'registered'
    -- The id breaks ties, because the app reads this in pages.
    order by p.full_name, p.id;
end;
$$;

revoke all on function public.event_roster(uuid) from public, anon;
grant execute on function public.event_roster(uuid) to authenticated;
