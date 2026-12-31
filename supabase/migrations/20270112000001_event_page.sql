-- T63 (ADR-024, ADR-025): an event's speakers, agenda, FAQ, contact and "who is running this".
-- Only new things are added; nothing the live screens read changes its shape.
-- Writes go through the functions below. A phone number is read only through a function.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------
create table public.event_speakers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  position smallint not null,
  name text not null check (length(name) between 2 and 120),
  designation text check (length(designation) <= 120),
  topic text check (length(topic) <= 200)
);

-- Times are the clock time in India on that day.
create table public.event_agenda (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  -- set_event_days keeps a day's id by its number. A removed day takes its items with it.
  event_day_id bigint not null references public.event_days (id) on delete cascade,
  position smallint not null,
  start_time time not null,
  end_time time,
  title text not null check (length(title) between 2 and 200),
  room text check (length(room) <= 120),
  constraint event_agenda_ends_after_start check (end_time > start_time)
);

create table public.event_faqs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  position smallint not null,
  question text not null check (length(question) between 2 and 300),
  answer text not null check (length(answer) between 1 and 2000)
);

-- A table of its own, so the phone number is in no row that anyone can select.
create table public.event_contacts (
  event_id uuid primary key references public.events (id) on delete cascade,
  name text not null check (length(name) between 2 and 120),
  email text check (length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone text check (phone ~ '^[6-9][0-9]{9}$'),
  constraint event_contacts_reachable check (email is not null or phone is not null)
);

create index event_speakers_event_id_idx on public.event_speakers (event_id, position);
create index event_agenda_event_id_idx on public.event_agenda (event_id);
create index event_agenda_event_day_id_idx on public.event_agenda (event_day_id);
create index event_faqs_event_id_idx on public.event_faqs (event_id, position);

-- "Who is running this": each person on the event team says for themselves. Both start off.
alter table public.event_helpers
  add column show_me boolean not null default false,
  add column show_phone boolean not null default false,
  add constraint event_helpers_phone_needs_name check (show_me or not show_phone);

revoke all on public.event_speakers, public.event_agenda, public.event_faqs, public.event_contacts
  from anon, authenticated;
grant select on public.event_speakers, public.event_agenda, public.event_faqs to anon, authenticated;
grant select (event_id, name, email) on public.event_contacts to anon, authenticated;
grant all on public.event_speakers, public.event_agenda, public.event_faqs, public.event_contacts
  to service_role;

alter table public.event_speakers enable row level security;
alter table public.event_agenda enable row level security;
alter table public.event_faqs enable row level security;
alter table public.event_contacts enable row level security;

-- The events policies apply inside exists(), so a draft stays with its team.
-- The approver has no events policy, so they get their own.
create policy "speakers are visible with their event"
  on public.event_speakers for select to anon, authenticated
  using (exists (select 1 from public.events e where e.id = event_id));
create policy "approvers read speakers"
  on public.event_speakers for select to authenticated
  using (public.can_review_event(event_id));

create policy "the agenda is visible with its event"
  on public.event_agenda for select to anon, authenticated
  using (exists (select 1 from public.events e where e.id = event_id));
create policy "approvers read the agenda"
  on public.event_agenda for select to authenticated
  using (public.can_review_event(event_id));

create policy "questions and answers are visible with their event"
  on public.event_faqs for select to anon, authenticated
  using (exists (select 1 from public.events e where e.id = event_id));
create policy "approvers read questions and answers"
  on public.event_faqs for select to authenticated
  using (public.can_review_event(event_id));

create policy "the contact is visible with its event"
  on public.event_contacts for select to anon, authenticated
  using (exists (select 1 from public.events e where e.id = event_id));
create policy "approvers read the contact"
  on public.event_contacts for select to authenticated
  using (public.can_review_event(event_id));

-- ---------------------------------------------------------------------------
-- 2. Who may change the page: the people who run the event, until it is over.
-- ---------------------------------------------------------------------------
-- Locks the event row, so two saves wait for each other.
-- Removing the contact is allowed after the event too.
create function public.event_for_page_edit(p_event_id uuid, p_removing boolean default false)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  select * into v_event from public.events where id = p_event_id for update;
  if not found or (not p_removing and v_event.status in ('completed', 'cancelled')) then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;
  return v_event;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Speakers, agenda, FAQ. Each takes the whole list: a row with a known id is changed,
--    a row without one is added, and a row left out is removed.
-- ---------------------------------------------------------------------------
create function public.set_event_speakers(p_event_id uuid, p_speakers jsonb)
returns setof public.event_speakers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events := public.event_for_page_edit(p_event_id);
  v_item jsonb;
  v_position bigint;
  v_id uuid;
  v_kept uuid[] := '{}';
  v_before jsonb;
  v_after jsonb;
begin
  if jsonb_typeof(p_speakers) is distinct from 'array' then
    raise exception 'invalid_speakers' using errcode = '22023';
  end if;
  if jsonb_array_length(p_speakers) > 20 then
    raise exception 'invalid_speakers' using errcode = '22023';
  end if;

  select jsonb_agg(to_jsonb(s) order by s.position) into v_before
  from public.event_speakers s where s.event_id = p_event_id;

  begin
    for v_item, v_position in
      select x, n from jsonb_array_elements(p_speakers) with ordinality as t(x, n)
    loop
      v_id := coalesce((v_item ->> 'id')::uuid, gen_random_uuid());
      if v_id = any (v_kept) then
        raise exception 'invalid_speakers' using errcode = '22023';
      end if;
      v_kept := v_kept || v_id;

      insert into public.event_speakers as s (id, event_id, position, name, designation, topic)
      values (v_id, p_event_id, v_position, trim(v_item ->> 'name'),
              nullif(trim(v_item ->> 'designation'), ''), nullif(trim(v_item ->> 'topic'), ''))
      on conflict (id) do update
        set position = excluded.position, name = excluded.name,
            designation = excluded.designation, topic = excluded.topic
        where s.event_id = excluded.event_id;
      -- The id belongs to another event.
      if not found then
        raise exception 'invalid_speakers' using errcode = '22023';
      end if;
    end loop;
  exception
    when data_exception or check_violation or not_null_violation then
      raise exception 'invalid_speakers' using errcode = '22023';
  end;

  delete from public.event_speakers where event_id = p_event_id and id <> all (v_kept);

  select jsonb_agg(to_jsonb(s) order by s.position) into v_after
  from public.event_speakers s where s.event_id = p_event_id;
  if v_before is distinct from v_after then
    perform public.log_change('event_edited', v_event.title, p_event_id, null, '{"speakers": true}');
  end if;

  return query select s.* from public.event_speakers s where s.event_id = p_event_id order by s.position;
end;
$$;

create function public.set_event_agenda(p_event_id uuid, p_items jsonb)
returns setof public.event_agenda
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events := public.event_for_page_edit(p_event_id);
  v_item jsonb;
  v_position bigint;
  v_id uuid;
  v_day bigint;
  v_kept uuid[] := '{}';
  v_before jsonb;
  v_after jsonb;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'invalid_agenda' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'invalid_agenda' using errcode = '22023';
  end if;

  select jsonb_agg(to_jsonb(a) order by a.position) into v_before
  from public.event_agenda a where a.event_id = p_event_id;

  begin
    for v_item, v_position in
      select x, n from jsonb_array_elements(p_items) with ordinality as t(x, n)
    loop
      v_id := coalesce((v_item ->> 'id')::uuid, gen_random_uuid());
      if v_id = any (v_kept) then
        raise exception 'invalid_agenda' using errcode = '22023';
      end if;
      v_kept := v_kept || v_id;

      select d.id into v_day from public.event_days d
      where d.event_id = p_event_id and d.day_no = (v_item ->> 'day_no')::smallint;
      if not found then
        raise exception 'invalid_agenda' using errcode = '22023';
      end if;

      insert into public.event_agenda as a
        (id, event_id, event_day_id, position, start_time, end_time, title, room)
      values (v_id, p_event_id, v_day, v_position, (v_item ->> 'start_time')::time,
              nullif(trim(v_item ->> 'end_time'), '')::time, trim(v_item ->> 'title'),
              nullif(trim(v_item ->> 'room'), ''))
      on conflict (id) do update
        set event_day_id = excluded.event_day_id, position = excluded.position,
            start_time = excluded.start_time, end_time = excluded.end_time,
            title = excluded.title, room = excluded.room
        where a.event_id = excluded.event_id;
      if not found then
        raise exception 'invalid_agenda' using errcode = '22023';
      end if;
    end loop;
  exception
    when data_exception or check_violation or not_null_violation then
      raise exception 'invalid_agenda' using errcode = '22023';
  end;

  delete from public.event_agenda where event_id = p_event_id and id <> all (v_kept);

  select jsonb_agg(to_jsonb(a) order by a.position) into v_after
  from public.event_agenda a where a.event_id = p_event_id;
  if v_before is distinct from v_after then
    perform public.log_change('event_edited', v_event.title, p_event_id, null, '{"agenda": true}');
  end if;

  return query
    select a.* from public.event_agenda a
    join public.event_days d on d.id = a.event_day_id
    where a.event_id = p_event_id
    order by d.day_no, a.start_time, a.position;
end;
$$;

create function public.set_event_faqs(p_event_id uuid, p_faqs jsonb)
returns setof public.event_faqs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events := public.event_for_page_edit(p_event_id);
  v_item jsonb;
  v_position bigint;
  v_id uuid;
  v_kept uuid[] := '{}';
  v_before jsonb;
  v_after jsonb;
begin
  if jsonb_typeof(p_faqs) is distinct from 'array' then
    raise exception 'invalid_faqs' using errcode = '22023';
  end if;
  if jsonb_array_length(p_faqs) > 30 then
    raise exception 'invalid_faqs' using errcode = '22023';
  end if;

  select jsonb_agg(to_jsonb(f) order by f.position) into v_before
  from public.event_faqs f where f.event_id = p_event_id;

  begin
    for v_item, v_position in
      select x, n from jsonb_array_elements(p_faqs) with ordinality as t(x, n)
    loop
      v_id := coalesce((v_item ->> 'id')::uuid, gen_random_uuid());
      if v_id = any (v_kept) then
        raise exception 'invalid_faqs' using errcode = '22023';
      end if;
      v_kept := v_kept || v_id;

      insert into public.event_faqs as f (id, event_id, position, question, answer)
      values (v_id, p_event_id, v_position, trim(v_item ->> 'question'), trim(v_item ->> 'answer'))
      on conflict (id) do update
        set position = excluded.position, question = excluded.question, answer = excluded.answer
        where f.event_id = excluded.event_id;
      if not found then
        raise exception 'invalid_faqs' using errcode = '22023';
      end if;
    end loop;
  exception
    when data_exception or check_violation or not_null_violation then
      raise exception 'invalid_faqs' using errcode = '22023';
  end;

  delete from public.event_faqs where event_id = p_event_id and id <> all (v_kept);

  select jsonb_agg(to_jsonb(f) order by f.position) into v_after
  from public.event_faqs f where f.event_id = p_event_id;
  if v_before is distinct from v_after then
    perform public.log_change('event_edited', v_event.title, p_event_id, null, '{"faqs": true}');
  end if;

  return query select f.* from public.event_faqs f where f.event_id = p_event_id order by f.position;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Contact
-- ---------------------------------------------------------------------------
-- Null, or an object with no name, email or phone, removes the contact.
create function public.set_event_contact(p_event_id uuid, p_contact jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_old public.event_contacts;
  v_new public.event_contacts;
  v_name text := nullif(trim(coalesce(p_contact ->> 'name', '')), '');
  v_email text := nullif(lower(trim(coalesce(p_contact ->> 'email', ''))), '');
  v_typed text := nullif(trim(coalesce(p_contact ->> 'phone', '')), '');
  v_phone text := regexp_replace(coalesce(p_contact ->> 'phone', ''), '\D', '', 'g');
begin
  v_event := public.event_for_page_edit(p_event_id, v_name is null and v_email is null and v_typed is null);
  if jsonb_typeof(p_contact) not in ('object', 'null') then
    raise exception 'invalid_contact' using errcode = '22023';
  end if;
  if length(v_phone) = 12 and left(v_phone, 2) = '91' then
    v_phone := right(v_phone, 10);
  end if;
  -- Text with no digits is a mistake, not an empty number.
  if v_typed is null then
    v_phone := null;
  end if;

  select * into v_old from public.event_contacts where event_id = p_event_id;

  if v_name is null and v_email is null and v_typed is null then
    delete from public.event_contacts where event_id = p_event_id;
  else
    begin
      insert into public.event_contacts (event_id, name, email, phone)
      values (p_event_id, v_name, v_email, v_phone)
      on conflict (event_id) do update
        set name = excluded.name, email = excluded.email, phone = excluded.phone;
    exception
      when check_violation or not_null_violation then
        raise exception 'invalid_contact' using errcode = '22023';
    end;
  end if;

  select * into v_new from public.event_contacts where event_id = p_event_id;
  if v_old is distinct from v_new then
    perform public.log_change('event_edited', v_event.title, p_event_id, null, '{"contact": true}');
  end if;
end;
$$;

-- The number, for people registered for the event until it is over, and the people who run it.
-- Null for anyone else.
create function public.event_contact_phone(p_event_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select c.phone from public.event_contacts c
  where c.event_id = p_event_id
    and (
      public.is_event_organizer(p_event_id)
      or exists (
        select 1 from public.registrations r
        join public.events e on e.id = r.event_id
        where r.event_id = p_event_id and r.user_id = auth.uid() and r.status = 'registered'
          and e.status not in ('completed', 'cancelled')
      )
    );
$$;

-- ---------------------------------------------------------------------------
-- 5. Who is running this
-- ---------------------------------------------------------------------------
-- A person says yes or takes it back for themselves only, at any time.
create function public.set_my_event_visibility(p_event_id uuid, p_show_me boolean, p_show_phone boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_show_me is null or p_show_phone is null or (p_show_phone and not p_show_me) then
    raise exception 'invalid_visibility' using errcode = '22023';
  end if;
  update public.event_helpers set show_me = p_show_me, show_phone = p_show_phone
  where event_id = p_event_id and user_id = auth.uid();
  if not found then
    raise exception 'not_event_team' using errcode = '42501';
  end if;
end;
$$;

-- Only people who said yes. The phone needs its own yes, a caller registered for the event,
-- and an event that is not over.
-- This runs with full rights, so it repeats who may see the event (the events policies).
create function public.event_public_team(p_event_id uuid)
returns table (full_name text, role public.event_role, is_team_lead boolean, phone text, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select r.status from public.registrations r
    where r.event_id = p_event_id and r.user_id = auth.uid()
  )
  select p.full_name, h.role, h.is_team_lead,
         case when h.show_phone and e.status not in ('completed', 'cancelled')
              and exists (select 1 from mine where status = 'registered') then p.phone end,
         coalesce(h.user_id = auth.uid(), false)
  from public.event_helpers h
  join public.profiles p on p.id = h.user_id
  join public.events e on e.id = h.event_id
  where h.event_id = p_event_id and h.show_me
    and (
      e.status in ('published', 'completed', 'cancelled')
      or public.is_event_organizer(p_event_id)
      or public.can_review_event(p_event_id)
      or exists (select 1 from mine where status in ('registered', 'waiting'))
      or exists (select 1 from public.event_helpers x where x.event_id = p_event_id and x.user_id = auth.uid())
    )
  order by case h.role when 'event_admin' then 0 when 'coordinator' then 1 else 2 end,
           h.is_team_lead desc, p.full_name, h.user_id;
$$;

-- ---------------------------------------------------------------------------
-- 6. Function permissions
-- ---------------------------------------------------------------------------
revoke all on function public.event_for_page_edit(uuid, boolean) from public, anon, authenticated;
revoke all on function public.set_event_speakers(uuid, jsonb) from public, anon;
grant execute on function public.set_event_speakers(uuid, jsonb) to authenticated;
revoke all on function public.set_event_agenda(uuid, jsonb) from public, anon;
grant execute on function public.set_event_agenda(uuid, jsonb) to authenticated;
revoke all on function public.set_event_faqs(uuid, jsonb) from public, anon;
grant execute on function public.set_event_faqs(uuid, jsonb) to authenticated;
revoke all on function public.set_event_contact(uuid, jsonb) from public, anon;
grant execute on function public.set_event_contact(uuid, jsonb) to authenticated;
revoke all on function public.set_my_event_visibility(uuid, boolean, boolean) from public, anon;
grant execute on function public.set_my_event_visibility(uuid, boolean, boolean) to authenticated;
revoke all on function public.event_contact_phone(uuid) from public, anon;
grant execute on function public.event_contact_phone(uuid) to authenticated;
-- Names that people chose to show are part of the public event page.
revoke all on function public.event_public_team(uuid) from public;
grant execute on function public.event_public_team(uuid) to anon, authenticated;
