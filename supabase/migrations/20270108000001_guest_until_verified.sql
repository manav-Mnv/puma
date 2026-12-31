-- T47: someone without a verified Parul email is treated as a guest, even after typing a student ID.
-- Typing an unused ID must not open student-only events or earn points.
-- Verification is linking a Parul email (AUTH-5), which sets verification_status.

create function public.is_unverified_outsider(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = p_user_id and not is_staff and verification_status <> 'verified'
  );
$$;

revoke execute on function public.is_unverified_outsider(uuid) from public, anon, authenticated;

-- Only a person's own new or re-activated registration is checked. Waiting-list promotion
-- and organiser actions keep working for registrations made before.
create function public.registrations_guest_rule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id = auth.uid()
     and new.status in ('registered', 'waiting')
     and (tg_op = 'INSERT' or old.status not in ('registered', 'waiting'))
     and public.is_unverified_outsider(new.user_id)
     and not exists (select 1 from public.events where id = new.event_id and guests_allowed) then
    raise exception 'guests_not_allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.registrations_guest_rule() from public, anon, authenticated;

create trigger registrations_guest_rule
before insert or update of status on public.registrations
for each row execute function public.registrations_guest_rule();

-- Guests earn no points. Skipping the row keeps the other awards of the event.
create function public.point_awards_guest_rule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_unverified_outsider(new.user_id) then
    return null;
  end if;
  return new;
end;
$$;

revoke execute on function public.point_awards_guest_rule() from public, anon, authenticated;

create trigger point_awards_guest_rule
before insert on public.point_awards
for each row execute function public.point_awards_guest_rule();
