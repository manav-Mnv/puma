import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const migrationDirectory = join(process.cwd(), 'supabase', 'migrations');
const hasQuestionsMigration = readdirSync(migrationDirectory).some(
  (file) => file.endsWith('.sql') && /\bfunction\s+public\.register_with_answers\s*\(/i.test(
    readFileSync(join(migrationDirectory, file), 'utf8'),
  ),
);

function runLocalSql(sql: string) {
  const database = process.env.E2E_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
  const url = new URL(database);
  // Query parameters on a libpq URI can override its hostname.
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.search) {
    throw new Error('The platform journey requires a local E2E_DB_URL without query parameters.');
  }
  // Do not inherit libpq settings such as PGHOSTADDR or PGSERVICE.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('PG')));
  const container = process.env.E2E_DB_CONTAINER;
  const localDockerHost = process.platform === 'win32' ? 'npipe:////./pipe/docker_engine' : 'unix:///var/run/docker.sock';
  const psqlOptions = ['-X', '-w', '-v', 'ON_ERROR_STOP=1', '-qAt'];
  const executable = container ? 'docker' : 'psql';
  const args = container
    ? ['--host', localDockerHost, 'exec', '-i', container, 'psql', ...psqlOptions, '-U', 'postgres', '-d', 'postgres']
    : [...psqlOptions, database];
  return execFileSync(executable, args, {
    env,
    input: sql,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

test('student sign-up, scoped approval, required answers and one scan per day', () => {
  test.skip(!hasQuestionsMigration, 'T49 registration RPC migration is absent from this checkout');

  const output = runLocalSql(`
    begin;
    do $journey$
    declare
      student_id uuid := gen_random_uuid();
      organiser_id uuid := gen_random_uuid();
      super_admin_id uuid := gen_random_uuid();
      approver_id uuid := gen_random_uuid();
      other_admin_id uuid := gen_random_uuid();
      workshop_id uuid := gen_random_uuid();
      question_id uuid := gen_random_uuid();
      institute smallint;
      home_department smallint;
      other_department smallint;
      day_one timestamptz := now() + interval '30 minutes';
      day_two timestamptz := day_one + interval '24 hours';
      ticket text;
      scan jsonb;
    begin
      insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
      select person, person || '@paruluniversity.ac.in', now(), jsonb_build_object('name', 'Journey Fixture')
      from unnest(array[student_id, organiser_id, super_admin_id, approver_id, other_admin_id]) as person;

      select id into strict institute from public.institutes where name = 'Parul Institute of Technology';
      insert into public.departments (institute_id, name) values (institute, 'Journey Home ' || workshop_id)
        returning id into home_department;
      insert into public.departments (institute_id, name) values (institute, 'Journey Other ' || workshop_id)
        returning id into other_department;
      update public.profiles set role = 'faculty', is_staff = true, institute_id = institute,
        staff_mis_id = 'JOURNEY001', designation = 'Professor'
        where id = organiser_id;
      update public.profiles set role = 'super_admin' where id = super_admin_id;

      set local role authenticated;
      perform set_config('request.jwt.claims', jsonb_build_object('sub', student_id, 'role', 'authenticated')::text, true);
      perform public.complete_signup(jsonb_build_object(
        'full_name', 'Journey Student', 'student_id', '25UG987801', 'institute_id', institute,
        'department_id', home_department, 'gender', 'male', 'programme', 'Engineering',
        'programme_years', 4, 'semester', 1, 'phone', '9876543211', 'residence', 'hosteller',
        'personal_email', 'journey-student@example.com', 'consent', true
      ));
      if public.signup_missing_fields() is distinct from array[]::text[] then
        raise exception 'Expected the student profile to be complete after sign-up';
      end if;

      perform set_config('request.jwt.claims', jsonb_build_object('sub', super_admin_id, 'role', 'authenticated')::text, true);
      perform public.grant_admin(approver_id, p_department_id => home_department);
      perform public.grant_admin(other_admin_id, p_department_id => other_department);

      perform set_config('request.jwt.claims', jsonb_build_object('sub', organiser_id, 'role', 'authenticated')::text, true);
      if (public.create_event_draft(jsonb_build_object(
        'id', workshop_id, 'title', 'Journey Workshop', 'venue', 'Seminar Hall',
        'starts_at', day_one, 'ends_at', day_two + interval '1 hour',
        'department_id', home_department
      ))).status::text is distinct from 'draft' then
        raise exception 'Expected the event to start as a draft';
      end if;
      perform public.set_event_days(workshop_id, jsonb_build_array(
        jsonb_build_object('starts_at', day_one, 'ends_at', day_one + interval '1 hour'),
        jsonb_build_object('starts_at', day_two, 'ends_at', day_two + interval '1 hour')
      ));
      perform public.set_event_questions(workshop_id, jsonb_build_array(jsonb_build_object(
        'id', question_id, 'kind', 'short_text', 'label', 'What would you like to learn?', 'required', true
      )));
      if (public.submit_event(workshop_id)).status::text is distinct from 'pending' then
        raise exception 'Expected the submitted event to wait for approval';
      end if;

      perform set_config('request.jwt.claims', jsonb_build_object('sub', other_admin_id, 'role', 'authenticated')::text, true);
      begin
        perform public.decide_request('event', workshop_id, true);
        raise exception 'An administrator from another department approved the event';
      exception when insufficient_privilege then
        if sqlerrm is distinct from 'not_your_request' then raise; end if;
      end;
      perform set_config('request.jwt.claims', jsonb_build_object('sub', approver_id, 'role', 'authenticated')::text, true);
      perform public.decide_request('event', workshop_id, true);

      perform set_config('request.jwt.claims', jsonb_build_object('sub', student_id, 'role', 'authenticated')::text, true);
      begin
        perform public.register_with_answers(workshop_id);
        raise exception 'Registration accepted an empty answer to a required question';
      exception when others then
        if sqlerrm is distinct from 'answers_required' then raise; end if;
      end;
      ticket := (public.register_with_answers(workshop_id, jsonb_build_object(question_id::text, 'Robotics'))).ticket_code;
      if ticket is null then raise exception 'Registration did not issue a ticket'; end if;

      -- Advance the fixture calendar around Postgres's fixed transaction clock.
      reset role;
      update public.event_days set starts_at = starts_at - interval '45 minutes', ends_at = ends_at - interval '45 minutes'
        where event_id = workshop_id;
      update public.events set starts_at = starts_at - interval '45 minutes', ends_at = ends_at - interval '45 minutes'
        where id = workshop_id;
      set local role authenticated;
      perform set_config('request.jwt.claims', jsonb_build_object('sub', organiser_id, 'role', 'authenticated')::text, true);
      scan := public.check_in_by_ticket(workshop_id, ticket);
      if scan ->> 'status' is distinct from 'ok' or scan ->> 'day_no' is distinct from '1' or
         scan ->> 'days_total' is distinct from '2' then
        raise exception 'Expected first scan on day one, got %', scan;
      end if;
      scan := public.check_in_by_ticket(workshop_id, ticket);
      if scan ->> 'status' is distinct from 'already' or scan ->> 'day_no' is distinct from '1' then
        raise exception 'Expected the day-one duplicate to return already, got %', scan;
      end if;

      reset role;
      update public.event_days set starts_at = starts_at - interval '24 hours', ends_at = ends_at - interval '24 hours'
        where event_id = workshop_id;
      update public.events set starts_at = starts_at - interval '24 hours', ends_at = ends_at - interval '24 hours'
        where id = workshop_id;
      set local role authenticated;
      scan := public.check_in_by_ticket(workshop_id, ticket);
      if scan ->> 'status' is distinct from 'ok' or scan ->> 'day_no' is distinct from '2' then
        raise exception 'Expected the same ticket to scan on day two, got %', scan;
      end if;
      scan := public.check_in_by_ticket(workshop_id, ticket);
      if scan ->> 'status' is distinct from 'already' or scan ->> 'day_no' is distinct from '2' then
        raise exception 'Expected the day-two duplicate to return already, got %', scan;
      end if;
      if (select array_agg(checked_in order by day_no) from public.event_day_counts(workshop_id))
         is distinct from array[1, 1] then
        raise exception 'Expected one persisted check-in on each day';
      end if;
    end;
    $journey$;
    rollback;
    select 'journey complete';
  `);
  expect(output.trim()).toBe('journey complete');
});
