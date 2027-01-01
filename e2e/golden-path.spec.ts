import { expect, test, type Browser, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';

// R1 exit condition (PRD §10): a Parul-email organizer and an ID-only student
// complete the loop on the website: sign up → profile → event → register →
// ticket → check-in → complete → certificate → public verify.

const DB_URL = process.env.E2E_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const PASSWORD = 'correct-horse-battery-9';
const run = Date.now().toString(36);

// No psql on your computer? E2E_DB_CONTAINER=supabase_db_edge runs it inside Docker.
const CONTAINER = process.env.E2E_DB_CONTAINER;

function sql(query: string) {
  const args = ['-v', 'ON_ERROR_STOP=1', '-At', '-c', query];
  const output = CONTAINER
    ? execFileSync('docker', ['exec', CONTAINER, 'psql', '-U', 'postgres', ...args], { stdio: 'pipe' })
    : execFileSync('psql', [DB_URL, ...args], { stdio: 'pipe' });
  return output.toString().trim();
}

type Clock = { hour: number; minute: number };

/** A start a few minutes ahead, on the pickers' 5-minute steps. The form refuses the past. */
function soon() {
  const ist = new Date(Date.now() + 340 * 60_000);
  const start = { hour: ist.getUTCHours(), minute: Math.floor(ist.getUTCMinutes() / 5) * 5 };
  const day = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(ist);
  // Node and the browser may disagree on the comma after the weekday.
  const dayName = new RegExp(`^${day.replace(/^(\w+),?/, '$1,?')}$`);
  return { day: dayName, start, end: { hour: (start.hour + 2) % 24, minute: start.minute } };
}

async function pickTime(page: Page, field: string, { hour, minute }: Clock) {
  await page.getByRole('button', { name: new RegExp(`^${field}: `) }).click();
  const pick = (group: string, name: string) =>
    page.getByRole('radiogroup', { name: `${field}: ${group}` }).getByRole('radio', { name, exact: true }).click();
  await pick('hour', String(hour % 12 || 12));
  await pick('minutes', String(minute).padStart(2, '0'));
  await pick('am or pm', hour < 12 ? 'am' : 'pm');
  await page.getByRole('button', { name: new RegExp(`^${field}: `) }).click();
}

async function signUp(page: Page, email: string) {
  await page.goto('/');
  await expect(page.getByText(/Sign in to EDGE/)).toBeVisible();
  await page.getByRole('button', { name: 'New here? Create an account' }).click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Who are you?' })).toBeVisible();
}

async function completeProfile(
  page: Page,
  { name, studentId }: { name: string; studentId: string; personalEmail?: string }
) {
  // Added before the form loads: other test files add departments while this one runs.
  sql(`insert into public.departments (institute_id, name)
       select id, 'E2E Dept' from public.institutes where name = 'Parul Institute of Technology'
       on conflict (institute_id, name) do nothing`);
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Enrollment / student ID').fill(studentId);
  await page.getByRole('radio', { name: 'Parul Institute of Technology' }).click();
  await page.getByRole('radio', { name: 'Prefer not to say' }).click();
  await page.getByLabel('Course / program').fill('B.Tech CSE');
  await page.getByRole('radio', { name: '4 years' }).click();
  await page.getByRole('radio', { name: '3', exact: true }).click();
  await page.getByLabel('Mobile number').fill('9876543210');
  await page.getByRole('radio', { name: 'Hosteller' }).click();
  await page.getByRole('radiogroup', { name: 'Department' }).getByRole('radio').first().click();
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('heading', { name: 'What’s on' })).toBeVisible();
  // Saved with a department, and still signed up after a reload.
  expect(
    sql(`select count(*) from public.profiles
         where student_id = '${studentId}' and home_department_id is not null and gender = 'prefer_not_to_say'
           and programme_years = 4 and semester = 3 and phone = '9876543210' and residence = 'hosteller'`)
  ).toBe('1');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'What’s on' })).toBeVisible();
}

async function newPage(browser: Browser) {
  const context = await browser.newContext();
  return context.newPage();
}

/** A computer, where staff get the left menu and their own list of events. */
async function computerPage(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1,
  });
  return context.newPage();
}

const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true }).click();

/** Steps 1 and 2 of the new-event form. */
async function aboutAndPlace(page: Page, title: string) {
  const when = soon();
  await page.getByLabel('Name of the event').fill(title);
  await page.getByLabel('What happens there?').fill('Intro to SwiftUI');
  await next(page);
  await page.getByRole('button', { name: 'Date: Choose a day' }).click();
  await page.getByRole('button', { name: when.day }).click();
  await pickTime(page, 'Starts', when.start);
  await pickTime(page, 'Ends', when.end);
  await page.getByLabel('Place', { exact: true }).fill('Seminar Hall 2');
  await next(page);
}

test('new event: faculty sends one for approval, a department admin’s own is live at once', async ({ browser }) => {
  const stamp = String(Date.now()).slice(-4);

  const faculty = await computerPage(browser);
  const facultyEmail = `maker.${run}@paruluniversity.ac.in`;
  await signUp(faculty, facultyEmail);
  await completeProfile(faculty, { name: 'Prof Iyer', studentId: `21FAC${stamp}` });
  sql(`update public.profiles set role = 'faculty' where parul_email = '${facultyEmail}'`);
  const queued = `Queued Talk ${run}`;
  await faculty.goto('/create');
  await aboutAndPlace(faculty, queued);
  await faculty.getByLabel('Your question').fill('Which laptop do you have?');
  await faculty.getByRole('button', { name: 'Add question' }).click();
  await faculty.getByRole('radio', { name: 'Required', exact: true }).click();
  await next(faculty);
  await faculty.getByRole('button', { name: 'Send for approval' }).click();
  await expect(faculty.getByText('Sent for approval', { exact: true })).toBeVisible();

  await faculty.goto('/');
  await faculty.reload();
  await faculty.getByRole('radio', { name: /^Waiting/ }).click();
  await expect(faculty.getByRole('link', { name: new RegExp(`^${queued},`) })).toBeVisible();
  expect(sql(`select q.required from public.event_questions q join public.events e on e.id = q.event_id
              where e.title = '${queued}'`)).toBe('t');

  const admin = await computerPage(browser);
  const adminEmail = `hod.${run}@paruluniversity.ac.in`;
  await signUp(admin, adminEmail);
  await completeProfile(admin, { name: 'Dr Rao', studentId: `22FAC${stamp}` });
  sql(`insert into public.departments (institute_id, name) values (1, 'Path ${run}')`);
  sql(`update public.profiles set role = 'ad', department_id = d.id from public.departments d
       where d.name = 'Path ${run}' and parul_email = '${adminEmail}'`);
  sql(`insert into public.admin_scopes (user_id, department_id)
       select p.id, d.id from public.profiles p, public.departments d
       where p.parul_email = '${adminEmail}' and d.name = 'Path ${run}'
       on conflict do nothing`);
  const live = `Open Lab ${run}`;
  await admin.goto('/create');
  await aboutAndPlace(admin, live);
  await next(admin);
  await admin.getByRole('button', { name: 'Publish now' }).click();
  await expect(admin.getByText('Your event is open')).toBeVisible();
  expect(sql(`select status from public.events where title = '${live}'`)).toBe('published');

  // The creator adds a helper on the Team section, and it is still there after a reload.
  const liveId = sql(`select id from public.events where title = '${live}'`);
  const helpers = () => sql(`select count(*) from public.event_helpers where event_id = '${liveId}'`);
  await admin.goto(`/event/${liveId}`);
  await admin.getByRole('radio', { name: 'Team' }).click();
  await admin.getByRole('button', { name: 'Add a helper' }).click();
  await admin.getByLabel('Enrolment number, staff ID or Parul email').fill(facultyEmail);
  await admin.getByRole('button', { name: 'Add to the team' }).click();
  await expect(admin.getByText('Prof Iyer', { exact: true })).toBeVisible();
  await admin.reload();
  await admin.getByRole('radio', { name: 'Team' }).click();
  await expect(admin.getByText('Prof Iyer', { exact: true })).toBeVisible();
  expect(helpers()).toBe('1');
  await admin.getByRole('button', { name: 'Remove Prof Iyer' }).click();
  await admin.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(admin.getByText('Prof Iyer is no longer in the team.')).toBeVisible();
  await expect(admin.getByText('Prof Iyer', { exact: true })).toHaveCount(0);
  expect(helpers()).toBe('0');
});

test('golden path: register → check-in → certificate → verify', async ({ browser }) => {
  const organizerEmail = `prof.${run}@paruluniversity.ac.in`;
  const studentEmail = `fresher.${run}@gmail.com`;
  // Digits of the time, so a second try gets a new ID.
  const studentId = `25UG${String(Date.now()).slice(-6)}`;
  const title = `Swift Workshop ${run}`;

  // 1. Organizer (Path A: Parul email → Verified) signs up and is made Faculty.
  const organizer = await newPage(browser);
  await signUp(organizer, organizerEmail);
  await completeProfile(organizer, { name: 'Prof Mehta', studentId: studentId.replace('25UG', '20FAC'), personalEmail: `mehta.${run}@gmail.com` });
  sql(`update public.profiles set role = 'faculty' where parul_email = '${organizerEmail}'`);

  // 2. Faculty makes an event and sends it. Faculty events wait for an admin.
  await organizer.goto('/create');
  await expect(organizer.getByText('Create', { exact: true })).toBeVisible();
  await aboutAndPlace(organizer, title);
  await next(organizer);
  await organizer.getByRole('button', { name: 'Send for approval' }).click();
  await organizer.getByRole('button', { name: 'See the event' }).click();
  await expect(organizer.getByRole('heading', { name: title })).toBeVisible();
  const eventUrl = new URL(organizer.url()).pathname;

  // Approval and the passing of a few minutes, both done in the database: the event is now live.
  sql(`update public.events set status = 'published', is_verified = true, starts_at = now() - interval '5 minutes',
       ends_at = now() + interval '2 hours' where title = '${title}'`);
  sql(`update public.event_days d set starts_at = e.starts_at, ends_at = e.ends_at
       from public.events e where e.id = d.event_id and e.title = '${title}'`);
  await organizer.reload();
  await expect(organizer.getByLabel(/^Verified/)).toBeVisible();

  // An unverified account counts as a guest, so the event has to allow guests (ADR-022).
  sql(`update public.events set guests_allowed = true where title = '${title}'`);

  // 3. ID-only student (Path B: personal email → Unverified) registers.
  const student = await newPage(browser);
  await signUp(student, studentEmail);
  await completeProfile(student, { name: 'Ravi Shah', studentId });
  // Students cannot create events: no tab, and the address leads back to Explore.
  await expect(student.getByText('Tickets', { exact: true })).toBeVisible();
  await expect(student.getByText('Create', { exact: true })).toHaveCount(0);
  await student.goto('/create');
  await expect(student.getByRole('heading', { name: 'What’s on' })).toBeVisible();
  await student.getByText(title).click();
  await student.getByRole('button', { name: 'I’m going' }).click();
  // Sign-up already asked for the study and contact details, so nothing else is asked here.
  await expect(student.getByText(/You’re going/)).toBeVisible();

  await student.goto('/tickets');
  const ticketCode = (await student.getByTestId('ticket-code').innerText()).trim();
  expect(ticketCode).toMatch(/^[0-9a-f]{32}$/);

  // 4. Organizer checks the student in (manual code: no camera in CI).
  await organizer.goto(eventUrl);
  await organizer.getByRole('button', { name: 'Scan tickets' }).click();
  await organizer.getByLabel('Or type the ticket code').fill(ticketCode);
  await organizer.getByRole('button', { name: 'Check in' }).click();
  await expect(organizer.getByText('✓ Checked in')).toBeVisible();
  await expect(organizer.getByText('Ravi Shah')).toBeVisible();
  await expect(organizer.getByText(studentId)).toBeVisible();
  await expect(organizer.getByText('Unverified', { exact: true })).toBeVisible();

  // Duplicate scan never creates a second attendance.
  await organizer.getByRole('button', { name: 'Scan next' }).click();
  await organizer.getByLabel('Or type the ticket code').fill(ticketCode);
  await organizer.getByRole('button', { name: 'Check in' }).click();
  await expect(organizer.getByText('⚠ Already checked in')).toBeVisible();

  // The projector screen shows the QR and the live count.
  await organizer.goto(`${eventUrl}/display`);
  await expect(organizer.getByText('1 checked in')).toBeVisible();

  // A phone that is signed out opens the projector QR: sign-in must not lose the check-in.
  const eventId = eventUrl.split('/').pop()!;
  const code = sql(
    `select public.checkin_code_for_slot(checkin_code, floor(extract(epoch from now()) / 20)::bigint) from public.events where id = '${eventId}'`,
  );
  const phone = await newPage(browser);
  await phone.goto(`/checkin/${eventId}?c=${code}`);
  await expect(phone.getByText(/Sign in to EDGE/)).toBeVisible();
  await phone.getByLabel('Email', { exact: true }).fill(studentEmail);
  await phone.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await phone.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(phone.getByRole('heading', { name: 'You’re in!' })).toBeVisible();
  expect(sql(`select count(*) from public.attendance a join public.registrations r on r.id = a.registration_id
              where r.event_id = '${eventId}'`)).toBe('1');

  // Once checked in, the student can no longer cancel from the event page.
  await student.goto(eventUrl);
  await expect(student.getByText('✓ Checked in')).toBeVisible();
  await expect(student.getByRole('button', { name: 'I can’t make it' })).toBeHidden();

  // 5. Organizer completes the event → one certificate.
  await organizer.goto(eventUrl);
  await organizer.getByRole('button', { name: 'Mark event complete' }).click();
  await organizer.getByRole('button', { name: 'Yes, complete and issue certificates' }).click();
  await expect(organizer.getByText('Event completed. 1 certificate issued.')).toBeVisible();

  // 6. Student opens the certificate.
  await student.goto('/certificates');
  await student.getByText(title).click();
  await expect(student.getByText(studentId)).toBeVisible();
  const serial = (await student.getByText(/^EDGE-[0-9A-F]{10}$/).first().innerText()).trim();

  // 7. Anyone (signed out) can verify it from the QR link.
  const visitor = await newPage(browser);
  await visitor.goto(`/verify/${serial}`);
  await expect(visitor.getByText('It’s real')).toBeVisible();
  await expect(visitor.getByText('Ravi Shah')).toBeVisible();
  await visitor.goto('/verify/EDGE-0000000000');
  await expect(visitor.getByText('Not one of ours')).toBeVisible();

  // Signed-out visitors can also read Terms and Privacy pages.
  await visitor.goto('/privacy');
  await expect(visitor.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();
  await visitor.goto('/terms');
  await expect(visitor.getByRole('heading', { name: 'Terms of Use' })).toBeVisible();
});
