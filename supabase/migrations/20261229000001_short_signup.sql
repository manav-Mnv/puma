-- T25 (ADR-013): shorter sign-up, registration details on first "I'm going",
-- drop gender, and load the 39 official Parul University institutes.

-- ---------------------------------------------------------------------------
-- 1. Institutes (docs/15_INSTITUTES.json): rename existing rows in place so
--    students stay linked, keep "Other" (is_other = true), never key on code.
-- ---------------------------------------------------------------------------
update public.institutes
set name = 'Parul Institute of Engineering and Technology'
where name = 'Parul Institute of Engineering & Technology';

update public.institutes
set name = 'Parul Institute of Management and Research'
where name = 'Parul Institute of Management & Research';

insert into public.institutes (name, is_other) values
  ('Parul Institute of Engineering and Technology', false),
  ('Parul Institute of Engineering and Technology (Diploma Studies)', false),
  ('Parul Institute of Technology', false),
  ('Parul Polytechnic Institute', false),
  ('Parul Institute of Computer Application', false),
  ('Parul Institute of Architecture and Research', false),
  ('Parul Institute of Design', false),
  ('Parul Institute of Management and Research', false),
  ('Parul Institute of Business Administration', false),
  ('Parul Institute of Commerce', false),
  ('Parul Institute of Law', false),
  ('Parul Institute of Hotel Management and Catering Technology', false),
  ('Parul Institute of Arts', false),
  ('Parul Institute of Fine Arts', false),
  ('Parul Institute of Performing Arts', false),
  ('Parul Institute of Social Work', false),
  ('Parul Institute of Library and Information Science', false),
  ('Parul Institute of Applied Sciences', false),
  ('College of Agriculture, Parul University', false),
  ('Parul Institute of Medical Sciences & Research', false),
  ('Parul Institute of Public Health', false),
  ('Parul Institute of Allied and Healthcare Sciences', false),
  ('Parul Institute of Paramedical and Health Sciences', false),
  ('Parul Institute of Nursing', false),
  ('Parul Institute of Ayurved', false),
  ('Parul Institute of Ayurved and Research', false),
  ('Jawaharlal Nehru Homoeopathic Medical College', false),
  ('Parul Institute of Homoeopathy and Research', false),
  ('Parul Institute of Physiotherapy', false),
  ('Parul Institute of Physiotherapy and Research', false),
  ('Parul Institute of Pharmacy', false),
  ('Parul Institute of Pharmacy and Research', false),
  ('School of Pharmacy', false),
  ('Institute of Pharmaceutical Sciences', false),
  ('Parul Institute of Pharmaceutical Education and Research', false),
  ('Ahmedabad Homoeopathic Medical College', false),
  ('Ahmedabad Physiotherapy College', false),
  ('Parul College of Pharmacy and Research', false),
  ('Rajkot Homoeopathic Medical College', false),
  ('Other', true)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Drop gender column and enum (stored values are intentionally deleted).
-- ---------------------------------------------------------------------------
alter table public.profiles drop constraint profiles_onboarded_requires_fields;
alter table public.profiles drop column gender;
drop type public.gender;

-- Students only need name, student ID, institute, and consent to finish sign-up.
-- Staff keep their existing required fields (minus gender).
alter table public.profiles add constraint profiles_onboarded_requires_fields check (
  onboarded_at is null or (
    full_name is not null and institute_id is not null and consent_at is not null
    and (
      (not is_staff and student_id is not null)
      or (is_staff and staff_mis_id is not null and designation is not null
          and phone is not null and personal_email is not null)
    )
  )
);

-- ---------------------------------------------------------------------------
-- 3. complete_onboarding: shorter student sign-up; silently ignores `gender`
--    so older Android apps continue to work.
-- ---------------------------------------------------------------------------
create or replace function public.complete_onboarding(p jsonb)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_staff boolean := coalesce(p ->> 'kind', 'student') = 'staff';
  v_student_id text := upper(regexp_replace(coalesce(p ->> 'student_id', ''), '\s', '', 'g'));
  v_mis_id text := upper(regexp_replace(coalesce(p ->> 'staff_mis_id', ''), '\s', '', 'g'));
  v_phone text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
  v_personal_email text := lower(trim(coalesce(p ->> 'personal_email', '')));
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform public.ensure_profile(v_uid);
  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;

  if length(v_phone) = 12 and left(v_phone, 2) = '91' then
    v_phone := right(v_phone, 10);
  end if;

  if v_staff then
    if v_profile.verification_status <> 'verified' then
      raise exception 'staff_requires_parul_email' using errcode = '22023';
    end if;
    if v_mis_id !~ '^[A-Z0-9/-]{2,30}$' then
      raise exception 'invalid_mis_id' using errcode = '22023';
    end if;
    if exists (select 1 from public.profiles where staff_mis_id = v_mis_id and id <> v_uid) then
      raise exception 'mis_id_taken' using errcode = '23505';
    end if;
    if v_phone !~ '^[6-9][0-9]{9}$' then
      raise exception 'invalid_phone' using errcode = '22023';
    end if;
    if v_personal_email = '' then
      v_personal_email := v_profile.personal_email;
    end if;
    if v_personal_email is null or v_personal_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      raise exception 'invalid_personal_email' using errcode = '22023';
    end if;
    if public.is_parul_email(v_personal_email) then
      raise exception 'personal_email_is_parul' using errcode = '22023';
    end if;
  else
    if v_student_id !~ '^([0-9]{2}[A-Z]{2,5}[0-9]{3,8}|[0-9]{10,15})$' then
      raise exception 'invalid_student_id' using errcode = '22023';
    end if;
    if left(v_student_id, 2)::int > (extract(year from now())::int % 100) then
      raise exception 'invalid_student_id_year' using errcode = '22023';
    end if;
    if exists (select 1 from public.profiles where student_id = v_student_id and id <> v_uid) then
      raise exception 'student_id_taken' using errcode = '23505';
    end if;
    -- Phone & personal email are optional for students during sign-up, but if provided must be valid.
    if v_phone <> '' and v_phone !~ '^[6-9][0-9]{9}$' then
      raise exception 'invalid_phone' using errcode = '22023';
    end if;
    if v_personal_email = '' then
      v_personal_email := v_profile.personal_email;
    elsif v_personal_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      raise exception 'invalid_personal_email' using errcode = '22023';
    elsif public.is_parul_email(v_personal_email) then
      raise exception 'personal_email_is_parul' using errcode = '22023';
    end if;
  end if;

  if exists (
    select 1 from public.institutes i
    where i.id = (p ->> 'institute_id')::smallint and i.is_other
  ) and nullif(trim(p ->> 'institute_other'), '') is null then
    raise exception 'institute_other_required' using errcode = '22023';
  end if;

  if coalesce((p ->> 'consent')::boolean, false) is not true then
    raise exception 'consent_required' using errcode = '22023';
  end if;

  begin
    update public.profiles
    set full_name = nullif(trim(p ->> 'full_name'), ''),
        is_staff = v_staff,
        student_id = case when v_staff then student_id else v_student_id end,
        staff_mis_id = case when v_staff then v_mis_id end,
        designation = case when v_staff then nullif(trim(p ->> 'designation'), '') end,
        institute_id = (p ->> 'institute_id')::smallint,
        institute_other = nullif(trim(p ->> 'institute_other'), ''),
        course = case when v_staff then null else coalesce(nullif(trim(p ->> 'course'), ''), course) end,
        year = case when v_staff then null else coalesce((p ->> 'year')::smallint, year) end,
        semester = case when v_staff then null else coalesce((p ->> 'semester')::smallint, semester) end,
        residence = case when v_staff then null else coalesce((p ->> 'residence')::public.residence, residence) end,
        phone = case when v_phone <> '' then v_phone else phone end,
        personal_email = nullif(v_personal_email, ''),
        consent_at = coalesce(consent_at, now()),
        onboarded_at = coalesce(onboarded_at, now())
    where id = v_uid
    returning * into v_profile;
  exception
    when unique_violation then
      raise exception 'student_id_taken' using errcode = '23505';
    when check_violation or not_null_violation or invalid_text_representation then
      raise exception 'incomplete_profile' using errcode = '22023';
  end;

  return v_profile;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. save_registration_details: second part collected on first "I'm going".
-- ---------------------------------------------------------------------------
create or replace function public.save_registration_details(p jsonb)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_phone text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
  v_course text := nullif(trim(coalesce(p ->> 'course', '')), '');
  v_year smallint;
  v_semester smallint;
  v_residence public.residence;
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;

  if length(v_phone) = 12 and left(v_phone, 2) = '91' then
    v_phone := right(v_phone, 10);
  end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;

  if v_course is null then
    raise exception 'incomplete_profile' using errcode = '22023';
  end if;

  begin
    v_year := (p ->> 'year')::smallint;
    v_semester := (p ->> 'semester')::smallint;
    v_residence := (p ->> 'residence')::public.residence;
  exception when invalid_text_representation then
    raise exception 'incomplete_profile' using errcode = '22023';
  end;

  if v_year is null or v_year not between 1 and 6
     or v_semester is null or v_semester not between 1 and 12
     or v_residence is null then
    raise exception 'incomplete_profile' using errcode = '22023';
  end if;

  update public.profiles
  set course = v_course,
      year = v_year,
      semester = v_semester,
      phone = v_phone,
      residence = v_residence
  where id = v_uid
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke all on function public.save_registration_details(jsonb) from public, anon;
grant execute on function public.save_registration_details(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. register_for_event: require the second part for students.
-- ---------------------------------------------------------------------------
create or replace function public.register_for_event(p_event_id uuid)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_event public.events;
  v_registration public.registrations;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if not found or v_profile.onboarded_at is null then
    raise exception 'profile_incomplete' using errcode = '42501';
  end if;
  if not v_profile.is_staff and (
    v_profile.course is null
    or v_profile.year is null
    or v_profile.semester is null
    or v_profile.phone is null
    or v_profile.residence is null
  ) then
    raise exception 'registration_details_missing' using errcode = '42501';
  end if;

  select * into v_event from public.events where id = p_event_id;
  if not found or v_event.status <> 'published' then
    raise exception 'event_not_open' using errcode = '22023';
  end if;
  if v_event.ends_at <= now() then
    raise exception 'event_ended' using errcode = '22023';
  end if;

  insert into public.registrations (event_id, user_id)
  values (p_event_id, v_uid)
  on conflict (event_id, user_id) do update
    set status = 'registered'
    where public.registrations.status <> 'registered'
  returning * into v_registration;

  if v_registration.id is null then
    select * into v_registration from public.registrations
    where event_id = p_event_id and user_id = v_uid;
  end if;

  return v_registration;
end;
$$;
