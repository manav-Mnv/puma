-- T64: organiser messages to everyone registered for an event.
-- Only people who run the event (is_event_organizer) can send.
-- Limit: 3 messages per event per calendar day in India (Asia/Kolkata).
-- Every message is stored in event_messages and recorded in change_log.
-- Writes go through send_event_message only; inbox rows are inserted in one
-- statement so notifications_push batches Expo Push calls in groups of 100.

create table public.event_messages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  title text not null check (length(trim(title)) between 2 and 120 and title !~ E'[\r\n]'),
  body text not null check (length(trim(body)) between 1 and 1000),
  recipient_count integer not null check (recipient_count > 0),
  sent_at timestamptz not null default now()
);

create index event_messages_event_sent_idx
  on public.event_messages (event_id, sent_at desc);
create index event_messages_sender_id_idx
  on public.event_messages (sender_id);

-- Organisers can read any message for their event; admins of the event's
-- department or institute can read messages for non-draft events.
create function public.can_read_event_messages(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and (
       public.is_event_organizer(p_event_id)
       or exists (
         select 1 from public.events e
         where e.id = p_event_id
           and e.status in ('published', 'completed', 'cancelled')
           and public.is_scope_admin(e.institute_id, e.department_id)
       )
     );
$$;

revoke all on public.event_messages from public, anon, authenticated;
grant select on public.event_messages to authenticated;
grant all on public.event_messages to service_role;

alter table public.event_messages enable row level security;

create policy "organizers and scope admins read event messages"
  on public.event_messages for select to authenticated
  using (public.can_read_event_messages(event_id));

-- Returns sent messages newest first with the sender's display name without
-- weakening profiles RLS.
create function public.event_messages_list(p_event_id uuid)
returns table (
  id uuid,
  title text,
  body text,
  recipient_count integer,
  sent_at timestamptz,
  sender_name text,
  is_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.can_read_event_messages(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;

  return query
  select m.id, m.title, m.body, m.recipient_count, m.sent_at,
         p.full_name, coalesce(m.sender_id = auth.uid(), false)
  from public.event_messages m
  left join public.profiles p on p.id = m.sender_id
  where m.event_id = p_event_id
  order by m.sent_at desc, m.id desc
  limit 200;
end;
$$;

create function public.send_event_message(p_event_id uuid, p_title text, p_body text)
returns public.event_messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_title text := regexp_replace(trim(coalesce(p_title, '')), '\s+', ' ', 'g');
  v_body text := regexp_replace(trim(coalesce(p_body, '')), E'\r\n?', E'\n', 'g');
  v_today integer;
  v_count integer;
  v_msg public.event_messages;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;

  -- Lock the event row so simultaneous sends cannot cross the daily limit.
  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception 'event_not_found' using errcode = 'P0002';
  end if;
  if v_event.status <> 'published' then
    raise exception 'event_not_open' using errcode = '22023';
  end if;
  if length(v_title) not between 2 and 120 or length(v_body) not between 1 and 1000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;
  if v_title ~ E'[\\x01-\\x1F\\x7F]' or v_body ~ E'[\\x01-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]' then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  select count(*)::int into v_today
  from public.event_messages
  where event_id = p_event_id
    and (sent_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date;
  if v_today >= 3 then
    raise exception 'message_daily_limit' using errcode = '22023';
  end if;

  -- One statement writes every inbox row, so notifications_push batches Expo calls by 100.
  insert into public.notifications (user_id, kind, title, body, link)
  select r.user_id, 'organizer_message', v_title,
         v_event.title || E'\n' || v_body,
         '/event/' || p_event_id
  from public.registrations r
  where r.event_id = p_event_id and r.status = 'registered';
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'no_recipients' using errcode = '22023';
  end if;

  insert into public.event_messages (event_id, sender_id, title, body, recipient_count)
  values (p_event_id, v_uid, v_title, v_body, v_count)
  returning * into v_msg;

  perform public.log_change(
    'event_message_sent',
    v_event.title,
    p_event_id,
    null,
    jsonb_build_object('message_id', v_msg.id, 'recipients', v_count, 'title', v_title)
  );

  return v_msg;
end;
$$;

revoke all on function public.can_read_event_messages(uuid) from public, anon;
grant execute on function public.can_read_event_messages(uuid) to authenticated;
revoke all on function public.event_messages_list(uuid) from public, anon;
grant execute on function public.event_messages_list(uuid) to authenticated;
revoke all on function public.send_event_message(uuid, text, text) from public, anon;
grant execute on function public.send_event_message(uuid, text, text) to authenticated;
