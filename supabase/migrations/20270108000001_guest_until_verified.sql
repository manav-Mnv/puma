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

-- Organisers must not see an unverified account as a Parul student in the list or CSV.
create or replace function public.registration_rows(p_event_id uuid, p_search text)
returns table (
  user_id uuid, full_name text, student_id text, is_guest boolean, college text, institute text,
  department text, programme text, batch smallint, semester smallint, phone text,
  residence public.residence, status public.registration_status, registered_at timestamptz,
  days_attended smallint[], answers jsonb, total bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.student_id, p.is_guest or (not p.is_staff and p.verification_status <> 'verified'),
         coalesce(p.guest_college, case when not p.is_staff and p.verification_status <> 'verified'
           then 'Unverified ID ' || p.student_id end),
         coalesce(p.institute_other, i.name), d.name, p.course, p.batch, p.semester, p.phone,
         p.residence, r.status, r.created_at,
         array(select ed.day_no::smallint
               from public.attendance a
               join public.attendance_days ad on ad.attendance_id = a.id
               join public.event_days ed on ed.id = ad.event_day_id
               where a.registration_id = r.id
               order by ed.day_no),
         coalesce((select jsonb_object_agg(x.question_id, x.value)
                   from public.event_answers x where x.registration_id = r.id), '{}'::jsonb),
         count(*) over ()
  from public.registrations r
  join public.profiles p on p.id = r.user_id
  left join public.institutes i on i.id = p.institute_id
  left join public.departments d on d.id = p.home_department_id
  where r.event_id = p_event_id
    -- Someone who cancelled no longer shares their details with the organiser.
    and r.status in ('registered', 'waiting')
    and (nullif(trim(p_search), '') is null
         or strpos(lower(coalesce(p.full_name, '')), lower(trim(p_search))) > 0
         or strpos(lower(coalesce(p.student_id, '')), lower(trim(p_search))) > 0)
  order by r.created_at, p.full_name, p.id;
$$;
