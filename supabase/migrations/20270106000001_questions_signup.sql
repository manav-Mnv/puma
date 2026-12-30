-- T49: custom event questions, guests and late registration flags, full first sign-up
-- (docs/19_API_CONTRACT.md, ADR-020). The old Android app cannot update, so existing function
-- signatures, return shapes and view columns are kept; view columns are only appended.

-- ---------------------------------------------------------------------------
-- 1. Types and columns
-- ---------------------------------------------------------------------------
create type public.question_kind as enum
  ('short_text', 'long_text', 'single_choice', 'multiple_choice', 'checkbox', 'link');
create type public.gender as enum ('female', 'male', 'non_binary', 'prefer_not_to_say');

alter table public.events
  add column guests_allowed boolean not null default false,
  add column late_registration boolean not null default false;

grant select (guests_allowed, late_registration) on public.events to anon, authenticated;

-- The programme name reuses the old column `course`.
alter table public.profiles
  add column gender public.gender,
  add column programme_years smallint check (programme_years between 1 and 6),
  add column home_department_id smallint references public.departments (id),
  add column batch smallint check (batch between 2000 and 2099),
  add column is_guest boolean not null default false,
  add column guest_college text check (length(guest_college) between 2 and 120);

create index profiles_home_department_id_idx on public.profiles (home_department_id);

alter table public.profiles add constraint profiles_guest_is_not_student
  check (not is_guest or (student_id is null and not is_staff));

alter table public.profiles drop constraint profiles_onboarded_requires_fields;
alter table public.profiles add constraint profiles_onboarded_requires_fields check (
  onboarded_at is null
  or (
    full_name is not null and institute_id is not null and consent_at is not null
    and (
      (not is_staff and student_id is not null)
      or (is_staff and staff_mis_id is not null and designation is not null
          and phone is not null and personal_email is not null)
    )
  )
  or (is_guest and full_name is not null and guest_college is not null
      and phone is not null and consent_at is not null)
);

create or replace view public.event_feed
with (security_invoker = true)
as
select
  e.id, e.title, e.description, e.venue, e.starts_at, e.ends_at, e.department_id,
  e.creator_id, e.creator_role, e.organizer_name, e.status, e.is_verified, e.cover_url,
  e.created_at, public.event_registered_count(e.id) as registered_count,
  e.club_id, e.remarks, e.seat_limit, public.event_waiting_count(e.id) as waiting_count,
  e.institute_id, e.helper_limit, e.cert_min_days, e.guests_allowed, e.late_registration
from public.events e;

grant select on public.event_feed to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Question and answer tables. Writes go through the functions below only.
-- ---------------------------------------------------------------------------
create table public.event_questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  position smallint not null,
  kind public.question_kind not null,
  label text not null check (length(label) between 2 and 300),
  help text check (length(help) <= 500),
  options jsonb,
  required boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  constraint event_questions_options_check check (
    case
      when kind in ('single_choice', 'multiple_choice') then
        coalesce(case when jsonb_typeof(options) = 'array'
                      then jsonb_array_length(options) between 2 and 30 end, false)
      else options is null
    end
  )
);

create index event_questions_event_id_idx on public.event_questions (event_id, position);

create table public.event_answers (
  registration_id uuid not null references public.registrations (id) on delete cascade,
  question_id uuid not null references public.event_questions (id) on delete cascade,
  value jsonb not null,
  answered_at timestamptz not null default now(),
  primary key (registration_id, question_id)
);

create index event_answers_question_id_idx on public.event_answers (question_id);

revoke all on public.event_questions, public.event_answers from anon, authenticated;
grant select on public.event_questions to anon, authenticated;
grant select on public.event_answers to authenticated;
grant all on public.event_questions, public.event_answers to service_role;

alter table public.event_questions enable row level security;
alter table public.event_answers enable row level security;

-- The events policies apply inside exists().
create policy "questions are visible with their event"
  on public.event_questions for select to anon, authenticated
  using (archived_at is null and exists (select 1 from public.events e where e.id = event_id));

create policy "users see their own answers"
  on public.event_answers for select to authenticated
  using (exists (
    select 1 from public.registrations r
    where r.id = registration_id and r.user_id = (select auth.uid())
  ));

-- ---------------------------------------------------------------------------
-- 3. Triggers
-- ---------------------------------------------------------------------------
create function public.event_answers_validate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_question public.event_questions;
  v_type text := jsonb_typeof(new.value);
  v_text text := new.value #>> '{}';
  v_ok boolean := false;
begin
  select q.* into v_question
  from public.event_questions q
  join public.registrations r on r.event_id = q.event_id
  where q.id = new.question_id and r.id = new.registration_id;
  if not found then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;

  case v_question.kind
    when 'short_text' then
      v_ok := v_type = 'string' and length(v_text) <= 300;
    when 'long_text' then
      v_ok := v_type = 'string' and length(v_text) <= 3000;
    when 'single_choice' then
      v_ok := v_type = 'string' and v_question.options ? v_text;
    when 'multiple_choice' then
      if v_type = 'array' then
        select count(*) > 0
               and count(*) = count(distinct x)
               and bool_and(jsonb_typeof(x) = 'string' and v_question.options ? (x #>> '{}'))
          into v_ok
        from jsonb_array_elements(new.value) x;
      end if;
    when 'checkbox' then
      v_ok := v_type = 'boolean';
    when 'link' then
      v_ok := v_type = 'string' and length(v_text) <= 500 and v_text ~* '^https?://[^\s/]+[^\s]*$';
  end case;

  if not coalesce(v_ok, false) then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger event_answers_validate
before insert or update on public.event_answers
for each row execute function public.event_answers_validate();

-- A student ID or staff account is never a guest. An admin-corrected batch is not overwritten.
create function public.profiles_derive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.student_id is not null or new.is_staff then
    new.is_guest := false;
    new.guest_college := null;
  end if;
  if new.student_id is null or new.is_staff then
    new.batch := null;
  elsif new.batch is null then
    new.batch := public.batch_from_student_id(new.student_id);
  end if;
  -- The old sign-up changes the institute only, so a department of another one is dropped.
  if new.home_department_id is not null and not exists (
    select 1 from public.departments d where d.id = new.home_department_id and d.institute_id = new.institute_id
  ) then
    new.home_department_id := null;
  end if;
  -- A guest who is given a student ID has no institute yet, so they sign up again.
  if tg_op = 'UPDATE' and old.is_guest and new.student_id is not null and new.institute_id is null then
    new.onboarded_at := null;
  end if;
  return new;
end;
$$;

create trigger profiles_derive
before insert or update of student_id, is_staff, institute_id, home_department_id on public.profiles
for each row execute function public.profiles_derive();

create function public.profiles_fill_awards()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.point_awards
  set batch = coalesce(batch, new.batch),
      department_id = coalesce(department_id, new.home_department_id)
  where user_id = new.id and (batch is null or department_id is null);
  return null;
end;
$$;

-- No column list: batch is usually set by profiles_derive, which "update of batch" would miss.
create trigger profiles_fill_awards
after update on public.profiles
for each row when (old.batch is distinct from new.batch
                   or old.home_department_id is distinct from new.home_department_id)
execute function public.profiles_fill_awards();

update public.profiles set batch = public.batch_from_student_id(student_id)
where student_id is not null and not is_staff;

update public.point_awards a set batch = p.batch
from public.profiles p
where p.id = a.user_id and a.batch is null and p.batch is not null;

-- ---------------------------------------------------------------------------
-- 4. Sign-up
-- ---------------------------------------------------------------------------
create function public.complete_signup(p jsonb)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := nullif(trim(p ->> 'full_name'), '');
  v_student_id text := upper(regexp_replace(coalesce(p ->> 'student_id', ''), '\s', '', 'g'));
  v_programme text := nullif(trim(p ->> 'programme'), '');
  v_phone text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
  v_email text := lower(trim(coalesce(p ->> 'personal_email', '')));
  v_other text := nullif(trim(p ->> 'institute_other'), '');
  v_institute smallint;
  v_is_other boolean;
  v_department smallint;
  v_gender public.gender;
  v_years smallint;
  v_semester smallint;
  v_residence public.residence;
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
  -- This form is for students. It would strip a staff member of their staff record.
  if v_profile.is_staff or v_profile.role = 'faculty' then
    raise exception 'already_staff' using errcode = '22023';
  end if;

  begin
    v_institute := (p ->> 'institute_id')::smallint;
    v_department := (p ->> 'department_id')::smallint;
    v_gender := (p ->> 'gender')::public.gender;
    v_years := (p ->> 'programme_years')::smallint;
    v_semester := (p ->> 'semester')::smallint;
    v_residence := (p ->> 'residence')::public.residence;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'incomplete_profile' using errcode = '22023';
  end;

  if length(v_phone) = 12 and left(v_phone, 2) = '91' then
    v_phone := right(v_phone, 10);
  end if;

  if v_student_id !~ '^([0-9]{2}[A-Z]{2,5}[0-9]{3,8}|[0-9]{10,15})$' then
    raise exception 'invalid_student_id' using errcode = '22023';
  end if;
  if left(v_student_id, 2)::int > (extract(year from now())::int % 100) then
    raise exception 'invalid_student_id_year' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles where student_id = v_student_id and id <> v_uid) then
    raise exception 'student_id_taken' using errcode = '23505';
  end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  if v_email = '' then
    v_email := v_profile.personal_email;
  elsif v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_personal_email' using errcode = '22023';
  elsif public.is_parul_email(v_email) then
    raise exception 'personal_email_is_parul' using errcode = '22023';
  end if;

  select i.is_other into v_is_other from public.institutes i where i.id = v_institute;
  if v_name is null or v_is_other is null or v_gender is null or v_programme is null
     or v_years is null or v_years not between 1 and 6
     or v_semester is null or v_semester not between 1 and 12
     or v_residence is null then
    raise exception 'incomplete_profile' using errcode = '22023';
  end if;
  if v_is_other and v_other is null then
    raise exception 'institute_other_required' using errcode = '22023';
  end if;
  if v_department is null then
    if exists (select 1 from public.departments where institute_id = v_institute) then
      raise exception 'invalid_department' using errcode = '22023';
    end if;
  elsif not exists (select 1 from public.departments where id = v_department and institute_id = v_institute) then
    raise exception 'invalid_department' using errcode = '22023';
  end if;
  if (p ->> 'consent') is distinct from 'true' then
    raise exception 'consent_required' using errcode = '22023';
  end if;

  begin
    update public.profiles
    set full_name = v_name,
        is_staff = false,
        staff_mis_id = null,
        designation = null,
        student_id = v_student_id,
        institute_id = v_institute,
        institute_other = v_other,
        home_department_id = v_department,
        gender = v_gender,
        course = v_programme,
        programme_years = v_years,
        semester = v_semester,
        year = ceil(v_semester / 2.0)::smallint,
        phone = v_phone,
        residence = v_residence,
        personal_email = v_email,
        consent_at = coalesce(consent_at, now()),
        onboarded_at = coalesce(onboarded_at, now())
    where id = v_uid
    returning * into v_profile;
  exception
    when unique_violation then
      raise exception 'student_id_taken' using errcode = '23505';
    when check_violation then
      raise exception 'incomplete_profile' using errcode = '22023';
  end;

  return v_profile;
end;
$$;

create function public.complete_guest_signup(p jsonb)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := nullif(trim(p ->> 'full_name'), '');
  v_college text := nullif(trim(p ->> 'college'), '');
  v_phone text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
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

  if v_profile.parul_email is not null
     or exists (select 1 from auth.users u where u.id = v_uid and public.is_parul_email(u.email)) then
    raise exception 'guest_has_parul_email' using errcode = '22023';
  end if;
  if v_profile.student_id is not null or v_profile.is_staff
     or (v_profile.onboarded_at is not null and not v_profile.is_guest) then
    raise exception 'already_onboarded' using errcode = '22023';
  end if;

  if length(v_phone) = 12 and left(v_phone, 2) = '91' then
    v_phone := right(v_phone, 10);
  end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  if v_name is null or v_college is null or length(v_college) not between 2 and 120 then
    raise exception 'incomplete_profile' using errcode = '22023';
  end if;
  if (p ->> 'consent') is distinct from 'true' then
    raise exception 'consent_required' using errcode = '22023';
  end if;

  update public.profiles
  set full_name = v_name,
      is_guest = true,
      guest_college = v_college,
      phone = v_phone,
      consent_at = coalesce(consent_at, now()),
      onboarded_at = coalesce(onboarded_at, now())
  where id = v_uid
  returning * into v_profile;

  return v_profile;
end;
$$;

create function public.signup_missing_fields()
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  p public.profiles;
  v_other_missing boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  -- No profile row leaves every field of p null, so everything is reported missing.
  select * into p from public.profiles where id = v_uid;
  v_other_missing := p.institute_other is null
    and exists (select 1 from public.institutes i where i.id = p.institute_id and i.is_other);

  if p.is_guest then
    return array_remove(array[
      case when p.full_name is null then 'full_name' end,
      case when p.guest_college is null then 'college' end,
      case when p.phone is null then 'phone' end,
      case when p.consent_at is null then 'consent' end], null);
  end if;

  if p.is_staff then
    return array_remove(array[
      case when p.full_name is null then 'full_name' end,
      case when p.staff_mis_id is null then 'staff_mis_id' end,
      case when p.designation is null then 'designation' end,
      case when p.institute_id is null then 'institute_id' end,
      case when v_other_missing then 'institute_other' end,
      case when p.phone is null then 'phone' end,
      case when p.personal_email is null then 'personal_email' end,
      case when p.consent_at is null then 'consent' end], null);
  end if;

  return array_remove(array[
    case when p.full_name is null then 'full_name' end,
    case when p.student_id is null then 'student_id' end,
    case when p.institute_id is null then 'institute_id' end,
    case when v_other_missing then 'institute_other' end,
    case when p.home_department_id is null
              and exists (select 1 from public.departments d where d.institute_id = p.institute_id)
         then 'department_id' end,
    case when p.gender is null then 'gender' end,
    case when p.course is null then 'programme' end,
    case when p.programme_years is null then 'programme_years' end,
    case when p.semester is null then 'semester' end,
    case when p.phone is null then 'phone' end,
    case when p.residence is null then 'residence' end,
    case when p.consent_at is null then 'consent' end], null);
end;
$$;

create function public.admin_set_batch(p_user_id uuid, p_batch smallint, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_target public.profiles;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_target from public.profiles where id = p_user_id for update;
  -- A missing person has null scopes, so only a global admin learns that they do not exist.
  if not public.is_scope_admin(v_target.institute_id, v_target.home_department_id) then
    raise exception 'not_scope_admin' using errcode = '42501';
  end if;
  if v_target.id is null or v_target.is_staff or v_target.is_guest then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  if p_batch is null or p_batch not between 2000 and 2099 then
    raise exception 'invalid_batch' using errcode = '22023';
  end if;
  if length(v_reason) not between 3 and 300 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  update public.profiles set batch = p_batch where id = p_user_id;
  update public.point_awards set batch = p_batch where user_id = p_user_id;
  perform public.log_change('batch_changed', null, null, p_user_id,
    jsonb_build_object('from', v_target.batch, 'to', p_batch, 'reason', v_reason));
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Organiser: questions and event options
-- ---------------------------------------------------------------------------
create function public.set_event_questions(p_event_id uuid, p_questions jsonb)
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
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  -- Same lock as registering, so nobody answers while the list changes.
  select * into v_event from public.events where id = p_event_id for update;
  if not found or not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  if jsonb_typeof(p_questions) is distinct from 'array' then
    raise exception 'invalid_questions' using errcode = '22023';
  end if;
  if jsonb_array_length(p_questions) > 30 then
    raise exception 'invalid_questions' using errcode = '22023';
  end if;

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
        if v_old.kind <> v_kind
           and exists (select 1 from public.event_answers where question_id = v_id) then
          raise exception 'question_has_answers' using errcode = '22023';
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

create function public.set_event_options(
  p_event_id uuid, p_guests_allowed boolean default null, p_late_registration boolean default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_event_organizer(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  if exists (select 1 from public.events where id = p_event_id and status in ('completed', 'cancelled')) then
    raise exception 'event_not_editable' using errcode = '22023';
  end if;
  update public.events
  set guests_allowed = coalesce(p_guests_allowed, guests_allowed),
      late_registration = coalesce(p_late_registration, late_registration)
  where id = p_event_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Registering and answering
-- ---------------------------------------------------------------------------
-- Internal. A null, blank or empty-list value clears the answer.
create function public.save_answers(p_registration_id uuid, p_event_id uuid, p_answers jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_value jsonb;
  v_question uuid;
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
    if not exists (select 1 from public.event_questions
                   where id = v_question and event_id = p_event_id and archived_at is null) then
      raise exception 'invalid_answer' using errcode = '22023';
    end if;

    if jsonb_typeof(v_value) = 'null' or v_value = '[]'::jsonb
       or (jsonb_typeof(v_value) = 'string' and trim(v_value #>> '{}') = '') then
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

-- Internal. A required checkbox must be ticked.
create function public.missing_required_answers(p_registration_id uuid, p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.event_questions q
  where q.event_id = p_event_id and q.required and q.archived_at is null
    and not exists (
      select 1 from public.event_answers a
      where a.registration_id = p_registration_id and a.question_id = q.id
        and (q.kind <> 'checkbox' or a.value = 'true'::jsonb)
    );
$$;

create function public.register_core(p_event_id uuid, p_answers jsonb)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_event public.events;
  v_existing public.registrations;
  v_registered integer;
  v_target public.registration_status;
  v_registration public.registrations;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if not found or v_profile.onboarded_at is null then
    raise exception 'profile_incomplete' using errcode = '42501';
  end if;
  if not v_profile.is_staff and not v_profile.is_guest and (
    v_profile.course is null
    or v_profile.year is null
    or v_profile.semester is null
    or v_profile.phone is null
    or v_profile.residence is null
  ) then
    raise exception 'registration_details_missing' using errcode = '42501';
  end if;

  -- Lock the event row so concurrent requests cannot claim the same last seat.
  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status <> 'published' then
    raise exception 'event_not_open' using errcode = '22023';
  end if;
  if v_event.ends_at <= now() then
    raise exception 'event_ended' using errcode = '22023';
  end if;

  -- Idempotent: pressing twice returns the existing registration/waitlist spot.
  select * into v_existing from public.registrations
  where event_id = p_event_id and user_id = v_uid;
  if found and v_existing.status in ('registered', 'waiting') then
    perform public.save_answers(v_existing.id, p_event_id, p_answers);
    return v_existing;
  end if;

  if v_profile.is_guest and not v_event.guests_allowed then
    raise exception 'guests_not_allowed' using errcode = '42501';
  end if;
  if not v_event.late_registration
     and exists (select 1 from public.event_days where event_id = p_event_id and day_no > 1)
     and exists (select 1 from public.event_days
                 where event_id = p_event_id and day_no = 1 and starts_at <= now()) then
    raise exception 'registration_closed' using errcode = '22023';
  end if;

  select count(*)::int into v_registered
  from public.registrations
  where event_id = p_event_id and status = 'registered';

  if v_event.seat_limit is not null and v_registered >= v_event.seat_limit then
    v_target := 'waiting';
  else
    v_target := 'registered';
  end if;

  insert into public.registrations (event_id, user_id, status, waiting_since, waiting_seq)
  values (
    p_event_id,
    v_uid,
    v_target,
    case when v_target = 'waiting' then now() else null end,
    case when v_target = 'waiting' then nextval('public.registrations_waiting_seq') else null end
  )
  on conflict (event_id, user_id) do update
    set status = excluded.status,
        waiting_since = excluded.waiting_since,
        waiting_seq = excluded.waiting_seq
    where public.registrations.status = 'cancelled'
  returning * into v_registration;

  if v_registration.id is null then
    select * into v_registration from public.registrations
    where event_id = p_event_id and user_id = v_uid;
  end if;

  perform public.save_answers(v_registration.id, p_event_id, p_answers);
  -- Raising rolls back the registration and its notification too.
  if public.missing_required_answers(v_registration.id, p_event_id) > 0 then
    raise exception 'answers_required' using errcode = '22023';
  end if;

  return v_registration;
end;
$$;

create or replace function public.register_for_event(p_event_id uuid)
returns public.registrations
language sql
security definer
set search_path = ''
as $$
  select * from public.register_core(p_event_id, '{}'::jsonb);
$$;

create function public.register_with_answers(p_event_id uuid, p_answers jsonb default '{}'::jsonb)
returns public.registrations
language sql
security definer
set search_path = ''
as $$
  select * from public.register_core(p_event_id, p_answers);
$$;

create function public.answer_event_questions(p_event_id uuid, p_answers jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_registration uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_event from public.events where id = p_event_id for update;
  select id into v_registration from public.registrations
  where event_id = p_event_id and user_id = v_uid and status in ('registered', 'waiting');
  if v_registration is null then
    raise exception 'not_registered' using errcode = 'P0002';
  end if;
  if v_event.status <> 'published' then
    raise exception 'event_not_open' using errcode = '22023';
  end if;
  if v_event.ends_at <= now() then
    raise exception 'event_ended' using errcode = '22023';
  end if;

  perform public.save_answers(v_registration, p_event_id, p_answers);
  return public.missing_required_answers(v_registration, p_event_id);
end;
$$;

create function public.my_pending_questions(p_event_id uuid default null)
returns table (
  event_id uuid, event_title text, question_id uuid, "position" smallint,
  kind public.question_kind, label text, help text, options jsonb, required boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.title, q.id, q.position, q.kind, q.label, q.help, q.options, q.required
  from public.registrations r
  join public.events e on e.id = r.event_id
  join public.event_questions q on q.event_id = e.id and q.archived_at is null
  where r.user_id = auth.uid() and r.status in ('registered', 'waiting')
    and e.status = 'published' and e.ends_at > now()
    and (p_event_id is null or e.id = p_event_id)
    and not exists (select 1 from public.event_answers a
                    where a.registration_id = r.id and a.question_id = q.id
                      and (q.kind <> 'checkbox' or not q.required or a.value = 'true'::jsonb))
  order by e.starts_at, e.id, q.position;
$$;

-- ---------------------------------------------------------------------------
-- 7. Registration list and download
-- ---------------------------------------------------------------------------
-- Internal: no permission check here.
create function public.registration_rows(p_event_id uuid, p_search text)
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
  select p.id, p.full_name, p.student_id, p.is_guest, p.guest_college,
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

-- Organiser or scope admin only. Coordinators and volunteers do not get phone numbers or answers.
create function public.can_list_registrations(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_event_organizer(p_event_id)
      or exists (select 1 from public.events e
                 where e.id = p_event_id and public.is_scope_admin(e.institute_id, e.department_id));
$$;

create function public.event_registrations(
  p_event_id uuid, p_search text default null, p_limit integer default 50, p_offset integer default 0)
returns table (
  user_id uuid, full_name text, student_id text, is_guest boolean, college text, institute text,
  department text, programme text, batch smallint, semester smallint, phone text,
  residence public.residence, status public.registration_status, registered_at timestamptz,
  days_attended smallint[], answers jsonb, total bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.can_list_registrations(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  return query
    select * from public.registration_rows(p_event_id, p_search)
    limit least(greatest(coalesce(p_limit, 50), 0), 200)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create function public.export_event_registrations(p_event_id uuid)
returns table (
  user_id uuid, full_name text, student_id text, is_guest boolean, college text, institute text,
  department text, programme text, batch smallint, semester smallint, phone text,
  residence public.residence, status public.registration_status, registered_at timestamptz,
  days_attended smallint[], answers jsonb, total bigint)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.can_list_registrations(p_event_id) then
    raise exception 'not_event_organizer' using errcode = '42501';
  end if;
  return query select * from public.registration_rows(p_event_id, null);
  get diagnostics v_count = row_count;
  perform public.log_change('list_downloaded', 'event', p_event_id, null,
    jsonb_build_object('rows', v_count));
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Points snapshot now uses the stored batch and home department; guests get none.
-- ---------------------------------------------------------------------------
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
-- 9. Function permissions
-- ---------------------------------------------------------------------------
revoke all on function
  public.event_answers_validate(),
  public.profiles_derive(),
  public.profiles_fill_awards(),
  public.save_answers(uuid, uuid, jsonb),
  public.missing_required_answers(uuid, uuid),
  public.register_core(uuid, jsonb),
  public.registration_rows(uuid, text),
  public.can_list_registrations(uuid),
  public.award_event_points(uuid)
from public, anon, authenticated;

revoke all on function
  public.complete_signup(jsonb),
  public.complete_guest_signup(jsonb),
  public.signup_missing_fields(),
  public.admin_set_batch(uuid, smallint, text),
  public.set_event_questions(uuid, jsonb),
  public.set_event_options(uuid, boolean, boolean),
  public.register_for_event(uuid),
  public.register_with_answers(uuid, jsonb),
  public.answer_event_questions(uuid, jsonb),
  public.my_pending_questions(uuid),
  public.event_registrations(uuid, text, integer, integer),
  public.export_event_registrations(uuid)
from public, anon;

grant execute on function
  public.complete_signup(jsonb),
  public.complete_guest_signup(jsonb),
  public.signup_missing_fields(),
  public.admin_set_batch(uuid, smallint, text),
  public.set_event_questions(uuid, jsonb),
  public.set_event_options(uuid, boolean, boolean),
  public.register_for_event(uuid),
  public.register_with_answers(uuid, jsonb),
  public.answer_event_questions(uuid, jsonb),
  public.my_pending_questions(uuid),
  public.event_registrations(uuid, text, integer, integer),
  public.export_event_registrations(uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- These two return a whole profile row, which now holds gender.
-- ---------------------------------------------------------------------------
create or replace function public.set_role(p_user_id uuid, p_role public.app_role, p_department_id smallint default null)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me public.app_role := public.my_role();
  v_profile public.profiles;
begin
  if v_me is null or v_me not in ('admin', 'super_admin') then
    raise exception 'not_allowed_to_set_role' using errcode = '42501';
  end if;
  if p_role = 'super_admin' or (p_role = 'admin' and v_me <> 'super_admin') then
    raise exception 'not_allowed_to_set_role' using errcode = '42501';
  end if;
  if p_role = 'club_lead' then
    raise exception 'host_comes_from_team' using errcode = '22023';
  end if;
  if p_role = 'ad' and not exists (select 1 from public.departments where id = p_department_id) then
    raise exception 'department_required' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;
  if v_profile.role = 'super_admin' or (v_profile.role = 'admin' and v_me <> 'super_admin') then
    raise exception 'not_allowed_to_set_role' using errcode = '42501';
  end if;
  -- An institute Admin was granted by the Super Admin, so only they change that person's role.
  if v_me <> 'super_admin' and exists (
    select 1 from public.admin_scopes where user_id = p_user_id and institute_id is not null
  ) then
    raise exception 'not_allowed_to_set_role' using errcode = '42501';
  end if;
  if p_role <> 'student' and v_profile.verification_status <> 'verified' then
    raise exception 'staff_requires_parul_email' using errcode = '22023';
  end if;
  -- Only the one Super Admin gets here, so two requests cannot pass this together.
  if p_role = 'admin' and v_profile.role <> 'admin'
     and (select count(*) from public.profiles where role = 'admin') >= 3 then
    raise exception 'too_many_admins' using errcode = '22023';
  end if;

  update public.profiles
  set role = p_role, department_id = case when p_role = 'ad' then p_department_id end
  where id = p_user_id;
  -- A student who is on a club team stays a host.
  perform public.sync_host_role(p_user_id);
  select * into v_profile from public.profiles where id = p_user_id;
  v_profile.gender := null;  -- only the person themself sees it (ADR-021)
  return v_profile;
end;
$$;

create or replace function public.admin_update_student_id(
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

  v_updated.gender := null;  -- only the person themself sees it (ADR-021)
  return v_updated;
end;
$$;
