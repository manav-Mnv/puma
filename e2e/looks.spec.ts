import { expect, test, type Browser, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

// Opens the main pages as each role, on a computer and a phone, light and dark, and saves
// one picture sheet per role in looks/. CI keeps them, so a change can be looked at without
// a database on your own computer.

const DB_URL = process.env.E2E_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const run = Date.now().toString(36);
const SIZES = { computer: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };
type Size = keyof typeof SIZES;

function sql(query: string) {
  return execFileSync('psql', [DB_URL, '-v', 'ON_ERROR_STOP=1', '-qAt', '-c', query], { stdio: 'pipe' })
    .toString()
    .trim();
}

type State = Awaited<ReturnType<Awaited<ReturnType<Browser['newContext']>>['storageState']>>;

function open(browser: Browser, size: Size, storageState?: State) {
  return browser.newContext({
    viewport: SIZES[size],
    deviceScaleFactor: 1,
    isMobile: size === 'phone',
    hasTouch: size === 'phone',
    storageState,
  });
}

/** Signs a new person up and gives them a role. Returns their saved session and ID. */
async function person(browser: Browser, role: string, n: number, login = role) {
  const context = await open(browser, 'phone');
  const page = await context.newPage();
  const email = `${login}.${run}@paruluniversity.ac.in`;
  // Added before the form loads: other test files add departments while this one runs.
  sql(`insert into public.departments (institute_id, name)
       select id, 'E2E Dept' from public.institutes where name = 'Parul Institute of Technology'
       on conflict (institute_id, name) do nothing`);
  await page.goto('/');
  await page.getByRole('button', { name: 'New here? Create an account' }).click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('correct-horse-battery-9');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Full name').fill(`Asha ${role.replace('_', ' ')}`);
  await page.getByLabel('Enrollment / student ID').fill(`25UG9${n}${run.slice(-4).replace(/\D/g, '1')}`);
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
  const id = sql(`select id from public.profiles where parul_email = '${email}'`);
  if (role !== 'student') sql(`update public.profiles set role = '${role}' where id = '${id}'`);
  const state = await context.storageState();
  await context.close();
  return { id, state };
}

async function settled(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.locator('.loading')).toHaveCount(0);
  await page.waitForTimeout(700); // screens slide in
  await expect(page.getByText('Something broke on this screen')).toHaveCount(0);
}

async function pictures(browser: Browser, role: string, paths: string[], state?: State, then?: (page: Page) => Promise<void>) {
  mkdirSync('looks', { recursive: true });
  for (const size of Object.keys(SIZES) as Size[]) {
    const shots: { caption: string; file: string }[] = [];
    for (const look of ['light', 'dark']) {
      const context = await open(browser, size, state);
      await context.addInitScript((dark) => localStorage.setItem('edge.dark', dark), look === 'dark' ? '1' : '0');
      const page = await context.newPage();
      for (const path of paths) {
        await page.goto(path);
        await settled(page);
        await then?.(page);
        await expect(page.locator('html')).toHaveAttribute('data-look', look);
        const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        const file = `looks/${role}-${size}-${look}-${shots.length}.png`;
        await page.screenshot({ path: file });
        const landed = new URL(page.url()).pathname;
        shots.push({
          caption: `${look} ${path.replace(/[0-9a-f-]{36}/, 'id')}${landed === path ? '' : ` → ${landed}`}${tooWide > 0 ? ` TOO WIDE by ${tooWide}` : ''}`,
          file,
        });
      }
      await context.close();
    }
    const sheet = await browser.newPage({ viewport: { width: 1500, height: 900 }, isMobile: false, deviceScaleFactor: 1 });
    const width = size === 'phone' ? 235 : 480;
    await sheet.setContent(
      `<body style="margin:8px;display:flex;flex-wrap:wrap;gap:8px;font:14px sans-serif;background:#999">${shots
        .map(
          ({ caption, file }) =>
            `<figure style="margin:0;width:${width}px"><figcaption>${caption}</figcaption><img width="${width}" src="data:image/png;base64,${readFileSync(file, 'base64')}"></figure>`
        )
        .join('')}</body>`
    );
    await sheet.screenshot({ path: `looks/sheet-${role}-${size}.png`, fullPage: true });
    await sheet.close();
  }
}

/** The staff left menu on a computer: exactly these pages, and each one opens. An empty list means no menu. */
async function menu(browser: Browser, state: State, expected: [label: string, path: string][]) {
  const context = await open(browser, 'computer', state);
  const page = await context.newPage();
  await page.goto('/');
  await settled(page);
  const nav = page.getByRole('navigation', { name: 'Main menu' });
  if (!expected.length) {
    await expect(page.getByRole('heading', { name: 'What’s on' })).toBeVisible();
    await expect(nav).toHaveCount(0);
  } else {
    await expect(nav.getByRole('link')).toHaveCount(expected.length);
    // Without the waiting count, which other tests change.
    const links = await nav
      .getByRole('link')
      .evaluateAll((all) => all.map((a) => [a.getAttribute('aria-label')!.replace(/, \d+$/, ''), a.getAttribute('href')]));
    expect(links).toEqual(expected);
    // By keyboard: Tab reaches the menu links, and Enter opens one.
    const [label, path] = expected[1];
    const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label')?.replace(/, \d+$/, ''));
    for (let i = 0; i < 20 && (await focused()) !== label; i++) await page.keyboard.press('Tab');
    expect(await focused()).toBe(label);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL((url) => url.pathname === path);
    await settled(page);
    for (const [label, path] of expected) {
      const link = nav.getByRole('link', { name: new RegExp(`^${label}(, \\d+)?$`) });
      await link.click();
      await settled(page);
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(link).toHaveAttribute('aria-current', 'page');
    }
  }
  await context.close();
}

test.describe.configure({ mode: 'serial', timeout: 300_000 });

let event = '';
let club = '';
let faculty: State;
let facultyId = '';

test.beforeAll(async ({ browser }) => {
  const host = await person(browser, 'faculty', 1);
  faculty = host.state;
  facultyId = host.id;
  sql(`insert into public.departments (institute_id, name)
       select 1, 'Looks CSE' where not exists (select 1 from public.departments where name = 'Looks CSE')`);
  club = sql(`insert into public.clubs (name, description, lead_id, status, department_id)
              select 'Looks Club ${run}', 'We build things together.', '${host.id}', 'approved', id
              from public.departments where name = 'Looks CSE' returning id`);
  sql(`insert into public.club_members (club_id, user_id, is_team) values ('${club}', '${host.id}', true)
       on conflict (club_id, user_id) do update set is_team = true`);
  event = sql(`insert into public.events (title, description, venue, starts_at, ends_at, creator_id, creator_role, organizer_name, status, is_verified)
               values ('Looks Workshop ${run}', 'An evening of small robots.', 'Seminar Hall 2', now() - interval '10 minutes',
                       now() + interval '2 hours', '${host.id}', 'faculty', 'Looks Club ${run}', 'published', true) returning id`);
});

test('dark mode: off at first, the switch turns it on, and it stays after a reload', async ({ browser }) => {
  const context = await open(browser, 'computer', faculty);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/profile');
  await settled(page);
  const toggle = page.getByRole('switch', { name: 'Dark mode' });
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText('What you can do here')).toBeVisible();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await page.reload();
  await settled(page);
  await expect(toggle).toBeChecked();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(6, 59, 41)');
  // React's "the page does not match" errors.
  expect(errors.filter((e) => /hydrat|did not match|#4(18|23|25)/i.test(e))).toEqual([]);

  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(toggle).not.toBeChecked();
  await page.keyboard.press('Enter');
  await expect(toggle).toBeChecked();
  await context.close();
});

test('dark mode: the page is dark before the app starts', async ({ browser }) => {
  const context = await open(browser, 'phone');
  await context.addInitScript(() => localStorage.setItem('edge.dark', '1'));
  await context.route('**/*.js', (route) => route.abort());
  const page = await context.newPage();
  await page.goto('/sign-in');
  await expect(page.locator('html')).toHaveAttribute('data-look', 'dark');
  await context.close();
});

test('pictures: signed out', async ({ browser }) => {
  await pictures(browser, 'signed-out', ['/sign-in', '/terms']);
});

test('pictures: faculty', async ({ browser }) => {
  await pictures(
    browser,
    'faculty',
    ['/', '/create', `/event/${event}`, `/event/${event}/edit`, `/event/${event}/scan`, `/event/${event}/display`, `/club/${club}/team`, '/clubs', '/manage/add-club', '/profile'],
    faculty
  );
  // On the team of the Looks club, so the menu has My club too.
  await menu(browser, faculty, [
    ['Events', '/'],
    ['New event', '/create'],
    ['My club', `/club/${club}`],
    ['Clubs', '/clubs'],
    ['My passes', '/tickets'],
    ['My profile', '/profile'],
  ]);
});

/** The four steps of the form, filled from a draft so every step can be opened. */
async function steps(browser: Browser, role: string, person: { id: string; state: State }) {
  const draft = sql(`insert into public.events (title, description, venue, starts_at, ends_at, creator_id, creator_role,
                                               department_id, organizer_name, status)
                     select 'Draft ${role} ${run}', 'An evening of small robots.', 'Seminar Hall 2', now() + interval '3 days',
                            now() + interval '3 days 2 hours', p.id, p.role, p.department_id, p.full_name, 'draft'
                     from public.profiles p where p.id = '${person.id}' returning id`);
  mkdirSync('looks', { recursive: true });
  for (const size of Object.keys(SIZES) as Size[]) {
    const context = await open(browser, size, person.state);
    const page = await context.newPage();
    await page.goto(`/create?id=${draft}`);
    await settled(page);
    for (const [i, label] of ['About', 'Day and place', 'Sign-up', 'Check and send'].entries()) {
      await page.getByRole('button', { name: `Step ${i + 1}: ${label}` }).click();
      await page.screenshot({ path: `looks/sheet-steps-${role}-${size}-${i + 1}.png`, fullPage: true });
    }
    await context.close();
  }
}

test('pictures: new event steps', async ({ browser }) => {
  await steps(browser, 'faculty', { id: facultyId, state: faculty });
});

test('pictures: staff event page', async ({ browser }) => {
  for (const n of [7, 8]) {
    const { id } = await person(browser, 'student', n, `student${n}`);
    sql(`insert into public.registrations (event_id, user_id) values ('${event}', '${id}')`);
  }
  const context = await open(browser, 'computer', faculty);
  const page = await context.newPage();
  await page.goto(`/event/${event}`);
  await expect(page.getByRole('button', { name: 'Download list for Excel' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Details of / }).first()).toBeVisible();
  await context.close();
  await pictures(browser, 'staff-event', [`/event/${event}`], faculty);
});

test('pictures: staff event team', async ({ browser }) => {
  const team = [
    ['event_admin', 5],
    ['coordinator', 6],
    ['volunteer', 9],
  ] as const;
  for (const [role, n] of team) {
    const { id } = await person(browser, 'student', n, `helper${n}`);
    sql(`insert into public.event_helpers (event_id, user_id, added_by, role)
         values ('${event}', '${id}', '${facultyId}', '${role}')`);
  }
  // The team is below the fold on a phone, so the picture scrolls down to it.
  await pictures(browser, 'staff-team', [`/event/${event}`], faculty, async (page) => {
    const tab = page.getByRole('radio', { name: 'Team' });
    // Only the computer's staff page has parts to pick.
    if (page.viewportSize()!.width < SIZES.computer.width) return;
    await tab.click();
    await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(3);
    await page.getByRole('button', { name: /^Remove / }).last().scrollIntoViewIfNeeded();
  });
});

test('pictures: staff event door', async ({ browser }) => {
  await pictures(browser, 'staff-door', [`/event/${event}`], faculty, async (page) => {
    // Only the computer's staff page has parts to pick.
    if (page.viewportSize()!.width < SIZES.computer.width) return;
    await page.getByRole('radio', { name: 'Check-in' }).click();
    await expect(page.getByLabel('Or type the ticket code')).toBeVisible();
    await page.getByRole('button', { name: 'Check in', exact: true }).scrollIntoViewIfNeeded();
  });
});

test('pictures: staff event certificates', async ({ browser }) => {
  // Everyone registered so far came, so the list has names on it.
  sql(`insert into public.attendance (registration_id, mode, scanned_by)
       select id, 'scan', '${facultyId}' from public.registrations where event_id = '${event}'
       on conflict (registration_id) do nothing`);
  await pictures(browser, 'staff-certificates', [`/event/${event}`], faculty, async (page) => {
    if (page.viewportSize()!.width < SIZES.computer.width) return;
    await page.getByRole('radio', { name: 'Certificates' }).click();
    await expect(page.getByText('Who gets a certificate?').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^Hold back / }).first()).toBeVisible();
    await page.getByRole('button', { name: /^Hold back / }).last().scrollIntoViewIfNeeded();
  });
});

test('pictures: student', async ({ browser }) => {
  const { id, state } = await person(browser, 'student', 2);
  sql(`insert into public.registrations (event_id, user_id) values ('${event}', '${id}')`);
  await pictures(
    browser,
    'student',
    ['/', '/tickets', '/clubs', `/event/${event}`, `/club/${club}`, '/inbox', '/certificates', '/profile'],
    state
  );
  await menu(browser, state, []);
});

/** Two events and a club that wait for the department admin, made by the faculty host. */
function requests() {
  for (const [title, days] of [['Looks Talk', 3], ['Looks Trip', 5]] as const) {
    sql(`insert into public.events (title, description, venue, starts_at, ends_at, department_id, creator_id, creator_role, organizer_name, status)
         select '${title} ${run}', 'A talk by our seniors.', 'Seminar Hall 2', now() + interval '${days} days',
                now() + interval '${days} days 2 hours', id, '${facultyId}', 'faculty', 'Looks Club ${run}', 'pending'
         from public.departments where name = 'Looks CSE' limit 1`);
  }
  sql(`insert into public.clubs (name, description, lead_id, status, department_id)
       select 'Looks Robotics ${run}', 'We want to build robots.', '${facultyId}', 'pending', id
       from public.departments where name = 'Looks CSE' limit 1`);
}

/** One request approved and one sent back on the staff page; both must stay so after a reload. */
async function answers(browser: Browser, state: State) {
  const context = await open(browser, 'computer', state);
  const page = await context.newPage();
  await page.goto('/ad');
  const row = (title: string) => page.getByRole('button').filter({ hasText: `${title} ${run}` });

  await row('Looks Trip').click();
  await page.getByRole('button', { name: 'Send back', exact: true }).click();
  await page.getByLabel('What should they change?').fill('Add who is going with them.');
  await page.getByRole('button', { name: 'Send back with this note' }).click();
  await expect(page.getByText(`You sent back “Looks Trip ${run}”`)).toBeVisible();

  await row('Looks Talk').click();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, approve' }).click();
  await expect(page.getByText(`You approved “Looks Talk ${run}”`)).toBeVisible();

  await page.reload();
  await settled(page);
  await expect(row('Looks Robotics')).toBeVisible();
  await expect(row('Looks Talk')).toHaveCount(0);
  await expect(row('Looks Trip')).toHaveCount(0);
  expect(sql(`select status from public.events where title = 'Looks Talk ${run}'`)).toBe('published');
  expect(sql(`select status || ': ' || remarks from public.events where title = 'Looks Trip ${run}'`)).toBe(
    'rejected: Add who is going with them.'
  );
  await context.close();
}

test('staff who do not approve are refused the approvals page', async ({ browser }) => {
  const context = await open(browser, 'computer', faculty);
  const page = await context.newPage();
  await page.goto('/ad');
  await expect(page.getByText('This page is not for your role')).toBeVisible();
  await page.goto('/admin/log');
  await expect(page.getByText('This page is not for your role')).toBeVisible();
  await page.goto('/manage/add-club');
  await expect(page.getByText('This page is not for your role')).toBeVisible();
  await page.goto('/admin/roles');
  await expect(page.getByText('This page is not for your role')).toBeVisible();
  await page.goto('/clubs');
  await expect(page.getByRole('link').filter({ hasText: `Looks Club ${run}` })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add a club' })).toHaveCount(0);
  // The old Manage address still has links to it: it leads to their events.
  await page.goto('/manage');
  await expect(page).toHaveURL((url) => url.pathname === '/');
  await context.close();
});

test('pictures: department admin', async ({ browser }) => {
  const { id, state } = await person(browser, 'ad', 3);
  sql(`update public.profiles set department_id = (select id from public.departments where name = 'Looks CSE' limit 1) where id = '${id}'`);
  await steps(browser, 'department-admin', { id, state });
  requests();
  await pictures(browser, 'department-admin', ['/', '/create', '/ad', '/clubs', '/manage/add-club', `/club/${club}`, '/profile'], state);
  await answers(browser, state);
  await menu(browser, state, [
    ['Events', '/'],
    ['Approvals', '/ad'],
    ['New event', '/create'],
    ['Clubs', '/clubs'],
    ['My passes', '/tickets'],
    ['My profile', '/profile'],
  ]);
});

test('a department admin adds a club and changes its team, and both stay after a reload', async ({ browser }) => {
  const { id, state } = await person(browser, 'ad', 0, 'clubadmin');
  sql(`update public.profiles set department_id = (select id from public.departments where name = 'Looks CSE' limit 1) where id = '${id}'`);
  // Two students the event pictures signed up.
  sql(`update public.profiles set full_name = 'Looks Member' where parul_email = 'student7.${run}@paruluniversity.ac.in'`);
  const name = `Added Club ${run}`;
  const context = await open(browser, 'computer', state);
  const page = await context.newPage();
  await page.goto('/manage/add-club');
  await page.getByLabel('Club name').fill(name);
  await page.getByLabel('What is it about?').fill('We fly paper planes.');
  await page.getByLabel('First person on the team').fill(`student8.${run}@paruluniversity.ac.in`);
  await page.getByRole('button', { name: 'Add club', exact: true }).click();
  await expect(page.getByText(`${name} is added.`)).toBeVisible();

  await page.goto('/clubs');
  await settled(page);
  await page.getByRole('link').filter({ hasText: name }).click();
  const newClub = sql(`select c.id from public.clubs c join public.departments d on d.id = c.department_id
                       where c.name = '${name}' and c.status = 'approved' and d.name = 'Looks CSE'`);
  await expect(page).toHaveURL((url) => url.pathname === `/club/${newClub}`);
  sql(`insert into public.club_members (club_id, user_id)
       select '${newClub}', id from public.profiles where full_name = 'Looks Member' and parul_email like '%.${run}@%'`);
  const onTeam = () =>
    sql(`select m.is_team from public.club_members m join public.profiles p on p.id = m.user_id
         where m.club_id = '${newClub}' and p.full_name = 'Looks Member'`);

  await page.reload();
  await page.getByRole('button', { name: 'Add to team: Looks Member' }).click();
  await expect(page.getByText('Looks Member is on the team.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Remove from team: Looks Member' })).toBeVisible();
  expect(onTeam()).toBe('t');

  await page.getByRole('button', { name: 'Remove from team: Looks Member' }).click();
  await page.getByRole('button', { name: 'Yes, take off' }).click();
  await expect(page.getByText('Looks Member is off the team.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Add to team: Looks Member' })).toBeVisible();
  expect(onTeam()).toBe('f');
  await context.close();
});

test('a department admin adds a club member by number and removes them, and both stay after a reload', async ({ browser }) => {
  const { state } = await person(browser, 'ad', 11, 'memberadmin');
  sql(`update public.profiles set department_id = (select id from public.departments where name = 'Looks CSE' limit 1)
       where parul_email = 'memberadmin.${run}@paruluniversity.ac.in'`);
  const added = await person(browser, 'student', 12, 'bynumber');
  sql(`update public.profiles set full_name = 'Looks Numbered' where id = '${added.id}'`);
  const number = sql(`select student_id from public.profiles where id = '${added.id}'`);
  const inClub = () => sql(`select count(*) from public.club_members where club_id = '${club}' and user_id = '${added.id}'`);
  const context = await open(browser, 'computer', state);
  const page = await context.newPage();
  await page.goto(`/club/${club}`);
  await settled(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByLabel('Student or staff number').fill(number);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(`Looks Numbered (ID ends in ${number.slice(-4)}) is now a member.`)).toBeVisible();
  await page.reload();
  await settled(page);
  await expect(page.getByRole('button', { name: 'Remove from club: Looks Numbered' })).toBeVisible();
  expect(inClub()).toBe('1');

  await page.getByRole('button', { name: 'Remove from club: Looks Numbered' }).click();
  await page.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(page.getByText('Looks Numbered is no longer in the club.')).toBeVisible();
  await page.reload();
  await settled(page);
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove from club: Looks Numbered' })).toHaveCount(0);
  expect(inClub()).toBe('0');
  await context.close();

  // A plain student is not offered the form.
  const plain = await open(browser, 'computer', added.state);
  const theirs = await plain.newPage();
  await theirs.goto(`/club/${club}`);
  await settled(theirs);
  await expect(theirs.getByRole('button', { name: /^Join / })).toBeVisible();
  await expect(theirs.getByRole('button', { name: 'Add', exact: true })).toHaveCount(0);
  await plain.close();

  await pictures(browser, 'staff-members', [`/club/${club}`], state, async (page) => {
    // Only the computer's staff page has the form.
    if (page.viewportSize()!.width < SIZES.computer.width) return;
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Cancel' }).scrollIntoViewIfNeeded();
  });
});

test('an admin adds a department under the university with a club, and the clubs page filters to it', async ({ browser }) => {
  // The single digits are all taken. The database limit of three admins is in set_role, not in this SQL update.
  const { state } = await person(browser, 'admin', 10, 'hubadmin');
  const hub = `Hub ${run}`;
  const name = `Hub Club ${run}`;
  const context = await open(browser, 'computer', state);
  const page = await context.newPage();
  await page.goto('/manage/add-club');
  await page.getByRole('radio', { name: 'Department', exact: true }).click();
  await page.getByRole('button', { name: 'Add a department' }).click();
  await page.getByRole('radio', { name: 'Directly under the university' }).click();
  await page.getByLabel('Department name').fill(hub);
  await page.getByRole('button', { name: 'Add department', exact: true }).click();
  await expect(page.getByText(`${hub} is in the list. You can choose it now.`)).toBeVisible();
  await page.getByRole('radio', { name: hub }).click();
  await page.getByLabel('Club name').fill(name);
  await page.getByLabel('What is it about?').fill('We make things.');
  await page.getByLabel('First person on the team').fill(`student8.${run}@paruluniversity.ac.in`);
  await page.getByRole('button', { name: 'Add club', exact: true }).click();
  await expect(page.getByText(`${name} is added.`)).toBeVisible();

  await page.goto('/clubs');
  await page.reload();
  await settled(page);
  await page.getByRole('radio', { name: hub }).click();
  await expect(page.getByRole('link').filter({ hasText: name })).toBeVisible();
  await expect(page.getByRole('link').filter({ hasText: `Looks Club ${run}` })).toHaveCount(0);
  expect(sql(`select institute_id is null from public.departments where name = '${hub}'`)).toBe('t');
  expect(
    sql(`select d.name from public.clubs c join public.departments d on d.id = c.department_id where c.name = '${name}'`)
  ).toBe(hub);
  await context.close();

  await pictures(browser, 'staff-hub', ['/manage/add-club', '/clubs'], state, async (page) => {
    // Only the computer's staff page has the parts below.
    if (page.viewportSize()!.width < SIZES.computer.width) return;
    if (new URL(page.url()).pathname === '/clubs') {
      await page.getByRole('radio', { name: hub }).click();
    } else {
      await page.getByRole('button', { name: 'Add a department' }).click();
      await page.getByRole('radio', { name: 'Directly under the university' }).click();
      await page.getByRole('button', { name: 'Cancel' }).first().scrollIntoViewIfNeeded();
    }
  });
});

/** A search finds a change that is older than the first page of the log. */
async function logSearch(browser: Browser, state: State) {
  sql(`insert into public.change_log (action, subject) values ('department_added', 'Oldest ${run}')`);
  sql(`insert into public.change_log (action, subject)
       select 'department_added', 'Newer ${run} ' || n from generate_series(1, 120) n`);
  const context = await open(browser, 'computer', state);
  const page = await context.newPage();
  await page.goto('/admin/log');
  await settled(page);
  await expect(page.getByText(`Newer ${run} 120`)).toBeVisible();
  await expect(page.getByText(`Oldest ${run}`)).toHaveCount(0);
  const search = page.getByLabel('Search by person, event or what happened');
  await search.fill(`oldest ${run}`);
  await expect(page.getByText(`Oldest ${run}`)).toBeVisible();
  await expect(page.getByText(`Newer ${run} 120`)).toHaveCount(0);
  await search.fill(`nothing ${run}`);
  await expect(page.getByText('No change matches your search.')).toBeVisible();
  await context.close();
}

/** One finished event in its own department: two students signed up and one of them came. */
function finished(name: string) {
  const department = sql(`insert into public.departments (institute_id, name) values (1, '${name}') returning id`);
  const done = sql(`insert into public.events (title, description, venue, starts_at, ends_at, department_id, creator_id, creator_role, organizer_name, status)
                    values ('${name}', 'A finished talk.', 'Seminar Hall 2', now() - interval '3 days', now() - interval '3 days' + interval '2 hours',
                            ${department}, '${facultyId}', 'faculty', 'Looks Club ${run}', 'completed') returning id`);
  sql(`insert into public.registrations (event_id, user_id)
       select '${done}', id from public.profiles
       where parul_email in ('student7.${run}@paruluniversity.ac.in', 'student8.${run}@paruluniversity.ac.in')`);
  sql(`insert into public.attendance (registration_id, mode, scanned_by)
       select id, 'scan', '${facultyId}' from public.registrations where event_id = '${done}' limit 1`);
}

/** The numbers page and its download hold what the database holds. */
async function numbers(browser: Browser, state: State, name: string) {
  const institute = sql(`select name from public.institutes where id = 1`);
  const context = await open(browser, 'computer', state);
  const page = await context.newPage();
  await page.goto('/super');
  await settled(page);
  const row = page.getByText(name, { exact: true }).locator('xpath=../..');
  await expect(row).toHaveText(`${name}${institute}12150 of 100`);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download numbers for Excel' }).click(),
  ]);
  expect(readFileSync(await file.path(), 'utf8')).toContain(`"${institute}","${name}","1","2","1"`);
  await context.close();
}

let owner: State;

test('pictures: super admin', async ({ browser }) => {
  const { state } = await person(browser, 'super_admin', 4);
  owner = state;
  finished(`Numbers ${run}`);
  await pictures(browser, 'super-admin', ['/', '/manage', '/clubs', '/manage/add-club', `/club/${club}`, '/super', '/admin/log', '/admin/roles', '/profile'], state);
  await menu(browser, state, [
    ['Events', '/'],
    ['Approvals', '/manage'],
    ['New event', '/create'],
    ['Clubs', '/clubs'],
    ['People', '/admin/roles'],
    ['Numbers', '/super'],
    ['Change log', '/admin/log'],
    ['My passes', '/tickets'],
    ['My profile', '/profile'],
  ]);
  await logSearch(browser, state);
  await numbers(browser, state, `Numbers ${run}`);
});

test('the super admin gives and removes roles on the people page, and they stay after a reload', async ({ browser }) => {
  // A student the team pictures signed up.
  const email = `helper9.${run}@paruluniversity.ac.in`;
  const id = sql(`update public.profiles set full_name = 'Looks Person' where parul_email = '${email}' returning id`);
  const now = () =>
    sql(`select p.role || ' ' || (select count(*) from public.admin_scopes s where s.user_id = p.id)
         from public.profiles p where p.id = '${id}'`);
  const find = async (page: Page) => {
    await page.getByLabel('Search by name, email or student ID').fill(email);
    await page.getByRole('button', { name: 'Change Looks Person' }).click();
  };
  await pictures(browser, 'staff-people', ['/admin/roles'], owner, async (page) => {
    // Only the computer's staff page has the parts below.
    if (page.viewportSize()!.width < SIZES.computer.width) return;
    await find(page);
    await page.getByRole('radio', { name: 'Department admin' }).click();
    await expect(page.getByRole('radio', { name: 'Looks CSE' })).toBeVisible();
  });

  const context = await open(browser, 'computer', owner);
  const page = await context.newPage();
  await page.goto('/admin/roles');
  await settled(page);
  await find(page);
  await page.getByRole('radio', { name: 'Department admin' }).click();
  await page.getByRole('radio', { name: 'Looks CSE' }).click();
  await page.getByRole('button', { name: 'Give this role' }).click();
  await expect(page.getByText('Looks Person has the role “Department admin” now.')).toBeVisible();
  expect(now()).toBe('ad 1');

  await page.reload();
  await settled(page);
  await page.getByRole('button', { name: 'Remove Looks Person from Looks CSE' }).click();
  await page.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(page.getByText('Looks Person is no longer Department admin of Looks CSE.')).toBeVisible();
  await page.reload();
  await settled(page);
  await expect(page.getByRole('button', { name: 'Remove Looks Person from Looks CSE' })).toHaveCount(0);
  expect(now()).toBe('student 0');

  await find(page);
  await page.getByRole('radio', { name: 'Faculty' }).click();
  await page.getByRole('button', { name: 'Give this role' }).click();
  await expect(page.getByText('Looks Person has the role “Faculty” now.')).toBeVisible();
  await page.reload();
  await settled(page);
  expect(now()).toBe('faculty 0');
  await find(page);
  await page.getByRole('button', { name: 'Remove role' }).click();
  await page.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(page.getByText('Looks Person no longer has the role.')).toBeVisible();
  expect(now()).toBe('student 0');
  await context.close();
});

test('a club team of 8 takes no more, and one taken off stays off after a reload', async ({ browser }) => {
  const full = sql(`insert into public.clubs (name, description, lead_id, status, department_id)
                    select 'Full Club ${run}', 'We are many.', '${facultyId}', 'approved', id
                    from public.departments where name = 'Looks CSE' limit 1 returning id`);
  // People the tests above signed up: 7 join the host on the team, and an 8th is only a member.
  sql(`insert into public.club_members (club_id, user_id, is_team)
       select '${full}', id, n <= 7 from (
         select id, row_number() over (order by parul_email) as n from public.profiles
         where parul_email like '%.${run}@%' and id <> '${facultyId}') people
       where n <= 8
       on conflict (club_id, user_id) do update set is_team = excluded.is_team`);
  sql(`insert into public.club_members (club_id, user_id, is_team) values ('${full}', '${facultyId}', true)
       on conflict (club_id, user_id) do update set is_team = true`);
  // The names repeat, so the two the test presses get their own.
  for (const [name, onTeam] of [['Looks Eighth', true], ['Looks Ninth', false]] as const) {
    sql(`update public.profiles set full_name = '${name}' where id =
         (select user_id from public.club_members
          where club_id = '${full}' and is_team = ${onTeam} and user_id <> '${facultyId}' limit 1)`);
  }
  const size = () => sql(`select count(*) from public.club_members where club_id = '${full}' and is_team`);
  expect(size()).toBe('8');

  const context = await open(browser, 'computer', faculty);
  const page = await context.newPage();
  const add = page.getByRole('button', { name: 'Add to team: Looks Ninth' });
  const notice = page.getByText('The team is full. Take someone off it before you add another person.');
  await page.goto(`/club/${full}`);
  await page.reload();
  await settled(page);
  await expect(page.getByText('8 of 8', { exact: true })).toBeVisible();
  await expect(notice).toBeVisible();
  await expect(add).toBeDisabled();

  await pictures(browser, 'staff-team-full', [`/club/${full}`], faculty, async (shown) => {
    // Only the computer's staff page has the count and the notice. Tall enough to show both.
    if (shown.viewportSize()!.width < SIZES.computer.width) return;
    await shown.setViewportSize({ width: SIZES.computer.width, height: 1500 });
    await expect(shown.getByText('8 of 8', { exact: true })).toBeVisible();
    await shown.getByText('The team is full.', { exact: false }).scrollIntoViewIfNeeded();
  });

  await page.getByRole('button', { name: 'Remove from team: Looks Eighth' }).click();
  await page.getByRole('button', { name: 'Yes, take off' }).click();
  await expect(page.getByText('Looks Eighth is off the team.')).toBeVisible();
  await page.reload();
  await settled(page);
  await expect(page.getByText('7 of 8', { exact: true })).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(add).toBeEnabled();
  expect(size()).toBe('7');
  await context.close();
});

test('a question added after registering is answered on the event page, and stays answered', async ({ browser }) => {
  const { id, state } = await person(browser, 'student', 14, 'latequestion');
  // Its own event, so the shared one stays as the other pictures expect it.
  const late = sql(`insert into public.events (title, description, venue, starts_at, ends_at, creator_id, creator_role, organizer_name, status, is_verified)
                    values ('Looks Questions ${run}', 'An evening of small robots.', 'Seminar Hall 2', now() + interval '2 days',
                            now() + interval '2 days 2 hours', '${facultyId}', 'faculty', 'Looks Club ${run}', 'published', true) returning id`);
  const registration = sql(`insert into public.registrations (event_id, user_id) values ('${late}', '${id}') returning id`);
  sql(`insert into public.event_questions (event_id, position, kind, label, options, required)
       values ('${late}', 1, 'short_text', 'Team name', null, true),
              ('${late}', 2, 'single_choice', 'T-shirt size', '["S", "M", "L"]', true)`);
  await pictures(browser, 'late-questions', [`/event/${late}`], state);

  const context = await open(browser, 'phone', state);
  const page = await context.newPage();
  await page.goto(`/event/${late}`);
  await page.getByLabel('Team name (required)').fill('Owls');
  await page.getByRole('radio', { name: 'M', exact: true }).click();
  await page.getByRole('button', { name: 'Send answers' }).click();
  await expect(page.getByText('Your answers are saved.')).toBeVisible();
  await page.reload();
  await settled(page);
  await expect(page.getByText('✓ You’re going')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send answers' })).toHaveCount(0);
  expect(sql(`select count(*) from public.event_answers where registration_id = '${registration}'`)).toBe('2');
  await context.close();
});

test('the first sign-up asks for every detail, on a phone and a computer', async ({ browser }) => {
  const context = await open(browser, 'phone');
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'New here? Create an account' }).click();
  await page.getByLabel('Email', { exact: true }).fill(`newcomer.${run}@paruluniversity.ac.in`);
  await page.getByLabel('Password', { exact: true }).fill('correct-horse-battery-9');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Who are you?' })).toBeVisible();
  const state = await context.storageState();
  await context.close();

  await pictures(browser, 'first-signup', ['/'], state);
  // The form is longer than a phone, so a second set shows how it ends.
  await pictures(browser, 'first-signup-end', ['/'], state, async (form) => {
    await form.getByLabel('Enrollment / student ID').fill('25UG030303');
    await form.getByRole('radio', { name: 'Parul Institute of Technology' }).click();
    await form.getByRole('radio', { name: '4 years' }).click();
    await form.getByRole('radio', { name: '3', exact: true }).click();
    await form.getByLabel('Mobile number').fill('12345');
    await form.getByRole('button', { name: 'Finish' }).scrollIntoViewIfNeeded();
  });
});

test('pictures: an event with several days', async ({ browser }) => {
  const { id, state } = await person(browser, 'student', 15, 'multiday');
  const camp = sql(`insert into public.events (title, description, venue, starts_at, ends_at, creator_id, creator_role, organizer_name, status, is_verified)
                    values ('Looks Camp ${run}', 'Three days of robots.', 'Robotics Lab', now() - interval '10 minutes',
                            now() + interval '2 days 2 hours', '${facultyId}', 'faculty', 'Looks Club ${run}', 'published', true) returning id`);
  sql(`delete from public.event_days where event_id = '${camp}'`);
  sql(`insert into public.event_days (event_id, day_no, label, starts_at, ends_at)
       select '${camp}', n, case when n = 2 then 'Build day' end,
              now() - interval '10 minutes' + (n - 1) * interval '1 day', now() + interval '2 hours' + (n - 1) * interval '1 day'
       from generate_series(1, 3) n`);
  sql(`insert into public.registrations (event_id, user_id) values ('${camp}', '${id}')`);
  sql(`insert into public.attendance (registration_id, mode, scanned_by)
       select id, 'scan', '${facultyId}' from public.registrations where event_id = '${camp}' and user_id = '${id}'`);

  const context = await open(browser, 'phone', state);
  const page = await context.newPage();
  await page.goto('/tickets');
  for (let i = 0; i < 2; i++) {
    await expect(page.getByText('You came on 1 of 3 days')).toBeVisible();
    await expect(page.getByLabel(/^Day 1, .*Came$/)).toBeVisible();
    await expect(page.getByLabel(/^Day 2 · Build day, .*Not checked in$/)).toBeVisible();
    await page.reload();
  }
  await context.close();

  // Signed out, neither the event page nor the ticket opens.
  const stranger = await open(browser, 'phone');
  const other = await stranger.newPage();
  for (const path of [`/event/${camp}`, '/tickets']) {
    await other.goto(path);
    await expect(other.getByRole('button', { name: 'New here? Create an account' })).toBeVisible();
    await expect(other.getByText(/You came on|· 3 days/)).toHaveCount(0);
  }
  await stranger.close();

  // The ticket is long on a phone, so the picture scrolls to its days.
  await pictures(browser, 'several-days', [`/event/${camp}`, '/tickets'], state, async (page) => {
    await page.getByText('Day 3', { exact: true }).scrollIntoViewIfNeeded();
  });
});

test('pictures: the events list narrowed to one department', async ({ browser }) => {
  const { state } = await person(browser, 'student', 16, 'filters');
  // Our own department and club, so events other tests add never change what is counted.
  const department = `Looks Events ${run}`;
  const departmentId = sql(`insert into public.departments (institute_id, name)
                            select id, '${department}' from public.institutes where name = 'Parul Institute of Technology' returning id`);
  const drones = sql(`insert into public.clubs (name, description, lead_id, status, department_id)
                      values ('Looks Drones ${run}', 'We fly things.', '${facultyId}', 'approved', ${departmentId}) returning id`);
  sql(`insert into public.events (title, description, venue, starts_at, ends_at, creator_id, creator_role, organizer_name, status, club_id)
       values ('Drone race ${run}', 'One evening.', 'Ground', now() + interval '3 days', now() + interval '3 days 2 hours',
               '${facultyId}', 'faculty', 'Looks Drones ${run}', 'published', '${drones}')`);
  const fest = sql(`insert into public.events (title, description, venue, starts_at, ends_at, creator_id, creator_role, organizer_name, status, department_id)
                    values ('Tech fest ${run}', 'Two days.', 'Main hall', now() + interval '4 days', now() + interval '5 days 2 hours',
                            '${facultyId}', 'faculty', 'Looks Faculty', 'published', ${departmentId}) returning id`);
  sql(`delete from public.event_days where event_id = '${fest}'`);
  sql(`insert into public.event_days (event_id, day_no, starts_at, ends_at)
       select '${fest}', n, now() + (n + 3) * interval '1 day', now() + (n + 3) * interval '1 day' + interval '2 hours'
       from generate_series(1, 2) n`);

  const narrow = async (page: Page) => {
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await page.getByRole('radio', { name: department }).click();
    await expect(page.getByRole('link', { name: /Drone race/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Tech fest.*· 2 days/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Looks Camp/ })).toHaveCount(0);
  };
  const context = await open(browser, 'phone', state);
  const page = await context.newPage();
  await page.goto('/');
  await narrow(page);
  await page.getByRole('radio', { name: `Looks Drones ${run}` }).click();
  await expect(page.getByRole('link', { name: /Tech fest/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('button', { name: 'Filter', exact: true })).toBeVisible();
  await context.close();

  // Signed out, there is no list at all.
  const stranger = await open(browser, 'phone');
  const other = await stranger.newPage();
  await other.goto('/');
  await expect(other.getByRole('button', { name: 'New here? Create an account' })).toBeVisible();
  await expect(other.getByRole('button', { name: /^Filter/ })).toHaveCount(0);
  await stranger.close();

  await pictures(browser, 'filters', ['/'], state, narrow);
});

test('pictures: badges by month and points', async ({ browser }) => {
  const { id, state } = await person(browser, 'student', 17, 'badges');
  const other = await person(browser, 'student', 18, 'nobadges');
  // A finished event I was scanned in at: the certificate is the badge, the award row is the points.
  const attended = (title: string, startsAt: string, points: number) => {
    const event = sql(`insert into public.events (title, venue, starts_at, ends_at, creator_id, creator_role, organizer_name, status, is_verified)
                       values ('${title}', 'Hall', ${startsAt}, ${startsAt} + interval '1 hour', '${facultyId}', 'faculty', 'Looks Faculty', 'completed', true) returning id`);
    const registration = sql(`insert into public.registrations (event_id, user_id, ticket_code, status)
                              values ('${event}', '${id}', 'BADGE-' || substr('${event}', 1, 8), 'registered') returning id`);
    const attendance = sql(`insert into public.attendance (registration_id, mode, scanned_by)
                            values ('${registration}', 'scan', '${facultyId}') returning id`);
    sql(`insert into public.certificates (attendance_id, snapshot)
         values ('${attendance}', jsonb_build_object('event_title', '${title}', 'event_starts_at', (${startsAt})::timestamptz,
                 'student_name', 'Asha student', 'issuer', 'Looks Faculty', 'venue', 'Hall', 'verification_status', 'verified'))`);
    sql(`insert into public.point_awards (user_id, event_id, reason, points, days)
         values ('${id}', '${event}', 'attended', ${points}, 1) on conflict (event_id, user_id) do update set points = ${points}`);
  };
  // Now and forty days ago: always two different months, also in India.
  attended(`Code Sprint ${run}`, `now()`, 10);
  attended(`Garba Night ${run}`, `now() - interval '40 days'`, 13);
  attended(`Robotics Day ${run}`, `now() - interval '40 days'`, 10);

  const context = await open(browser, 'phone', state);
  const page = await context.newPage();
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: '1 badge' })).toBeVisible();
  await expect(page.getByText('33 points')).toBeVisible();
  await page.getByRole('radio', { name: 'All badges' }).click();
  await expect(page.getByRole('heading', { name: '3 badges' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('33 points')).toBeVisible();
  await context.close();

  // Someone else sees none of my badges or points.
  const theirs = await open(browser, 'phone', other.state);
  const their = await theirs.newPage();
  await their.goto('/profile');
  await expect(their.getByRole('heading', { name: '0 badges' })).toBeVisible();
  await expect(their.getByText('0 points')).toBeVisible();
  await theirs.close();

  await pictures(browser, 'badges', ['/profile'], state, async (p) => {
    await p.getByRole('radio', { name: 'All badges' }).click();
    await expect(p.getByText('33 points')).toBeVisible();
    await p.waitForTimeout(3000); // the pile starts again, and badges take a moment to land
  });
});

test('pictures: finding a club, joining and leaving', async ({ browser }) => {
  test.setTimeout(240_000);
  const me = await person(browser, 'student', 19, 'clubfind');
  const drone = `Drone Club ${run}`;
  const choir = `Choir Club ${run}`;
  const droneId = sql(`insert into public.clubs (name, description, lead_id, status, department_id)
                       select '${drone}', 'We fly small things.', '${facultyId}', 'approved', id
                       from public.departments where name = 'Looks CSE' limit 1 returning id`);
  const choirId = sql(`insert into public.clubs (name, description, lead_id, status)
                       values ('${choir}', 'We sing together.', '${facultyId}', 'approved') returning id`);
  const mine = () => sql(`select count(*) from public.club_members where club_id = '${droneId}' and user_id = '${me.id}'`);

  const context = await open(browser, 'phone', me.state);
  const page = await context.newPage();
  await page.goto('/clubs');
  await page.getByLabel('Search clubs').fill(run);
  await expect(page.getByText(drone)).toBeVisible();
  await page.getByRole('radio', { name: 'University', exact: true }).click();
  await expect(page.getByText(choir)).toBeVisible();
  await expect(page.getByText(drone)).toHaveCount(0);
  await page.getByRole('radio', { name: 'All', exact: true }).click();

  await page.getByRole('button', { name: `Join ${drone}` }).click();
  await expect(page.getByRole('button', { name: `Join ${drone}` })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(drone)).toBeVisible();
  await expect(page.getByRole('button', { name: `Join ${drone}` })).toHaveCount(0);
  expect(mine()).toBe('1');

  await page.goto(`/club/${droneId}`);
  await expect(page.getByText(/^Parul University · .+ · Looks CSE$/)).toBeVisible();
  await page.getByRole('button', { name: `Leave ${drone}` }).click();
  await expect(page.getByRole('button', { name: `Join ${drone}` })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: `Join ${drone}` })).toBeVisible();
  expect(mine()).toBe('0');
  await context.close();

  // Without signing in there is no club to see or join.
  const stranger = await open(browser, 'phone');
  const other = await stranger.newPage();
  await other.goto(`/club/${droneId}`);
  await expect(other.getByRole('button', { name: 'New here? Create an account' })).toBeVisible();
  await expect(other.getByText(drone)).toHaveCount(0);
  await stranger.close();

  // Pictured as a plain student, with an institute's club: institute names are the longest.
  sql(`insert into public.clubs (name, description, lead_id, status, institute_id)
       select 'Film Club ${run}', 'We make short films.', '${facultyId}', 'approved', id
       from public.institutes order by length(name) desc limit 1`);
  await pictures(browser, 'clubfind', ['/clubs', `/club/${droneId}`], me.state, async (p) => {
    if (new URL(p.url()).pathname !== '/clubs') return;
    await p.getByLabel('Search clubs').fill(run);
    await expect(p.getByText(drone)).toBeVisible();
  });

  // On a club's team the organiser tools show on a phone. A team member counts as staff,
  // so a computer shows the staff page from here on.
  sql(`insert into public.club_members (club_id, user_id, is_team) values ('${choirId}', '${me.id}', true)`);
  const team = await open(browser, 'phone', me.state);
  const teamPage = await team.newPage();
  await teamPage.goto(`/club/${choirId}`);
  await expect(teamPage.getByText('Organiser tools')).toBeVisible();
  await team.close();
  await pictures(browser, 'clubfind-team', [`/club/${choirId}`], me.state);
});

test('pictures: a filled event page, with the numbers only for someone registered', async ({ browser }) => {
  const full = sql(`insert into public.events (title, description, venue, starts_at, ends_at, creator_id, creator_role, organizer_name, status, is_verified)
                    select 'Looks Robot Day ${run}', 'Build a small robot with us.', 'Seminar Hall 2', now() + interval '4 days',
                           now() + interval '4 days 3 hours', '${facultyId}', 'faculty', 'Looks Club ${run}', 'published', true returning id`);
  sql(`insert into public.event_speakers (event_id, position, name, designation, topic)
       values ('${full}', 1, 'Neha Shah', 'Assistant Professor, CSE', 'How a robot sees');
       insert into public.event_agenda (event_id, event_day_id, position, start_time, end_time, title, room)
       select '${full}', id, 1, '10:00', '11:00', 'Opening talk', 'Hall 2' from public.event_days where event_id = '${full}' and day_no = 1;
       insert into public.event_faqs (event_id, position, question, answer)
       values ('${full}', 1, 'Do I need a laptop?', 'Yes, please bring one.');
       insert into public.event_contacts (event_id, name, email, phone)
       values ('${full}', 'Ravi Patel', 'ravi@paruluniversity.ac.in', '9812345678');
       insert into public.event_helpers (event_id, user_id, added_by, role, show_me, show_phone)
       values ('${full}', '${facultyId}', '${facultyId}', 'event_admin', true, true)`);
  const { id, state } = await person(browser, 'student', 20, 'pagereader');

  const context = await open(browser, 'phone', state);
  const page = await context.newPage();
  await page.goto(`/event/${full}`);
  await expect(page.getByText('Opening talk')).toBeVisible();
  await expect(page.getByText('Who is running this')).toBeVisible();
  await expect(page.getByText('Ravi Patel')).toBeVisible();
  // Not registered yet: no number of any kind, once every answer is in.
  await settled(page);
  await expect(page.getByText(/^[6-9]\d{9}$/)).toHaveCount(0);
  sql(`insert into public.registrations (event_id, user_id) values ('${full}', '${id}')`);
  await page.reload();
  await expect(page.getByText('9812345678')).toBeVisible();
  await expect(page.getByText('9876543210')).toBeVisible();
  await context.close();

  const end = async (p: Page) => {
    await p.getByRole('button', { name: 'Do I need a laptop?' }).click();
    await p.getByText('Ravi Patel').scrollIntoViewIfNeeded();
  };
  await pictures(browser, 'page-top', [`/event/${full}`], state, async (p) => {
    await p.getByText('How a robot sees').scrollIntoViewIfNeeded();
  });
  await pictures(browser, 'page-end', [`/event/${full}`], state, end);
});

test('pictures: the people who run an event write its page, and it survives a reload', async ({ browser }) => {
  const owner = await person(browser, 'faculty', 21, 'pageowner');
  const event = sql(`insert into public.events (title, description, venue, starts_at, ends_at, creator_id, creator_role, organizer_name, status, is_verified)
                     select 'Looks Page Day ${run}', 'A day of talks.', 'Seminar Hall 2', now() + interval '6 days',
                            now() + interval '6 days 3 hours', '${owner.id}', 'faculty', 'Looks Club ${run}', 'published', true returning id`);

  const context = await open(browser, 'phone', owner.state);
  const page = await context.newPage();
  await page.goto(`/event/${event}/page`);
  await page.getByRole('button', { name: 'Add a speaker' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Neha Shah');
  await page.getByLabel('Who they are (optional)').fill('Assistant Professor, CSE');
  await page.getByRole('button', { name: 'Save speakers' }).click();
  await expect(page.getByText('Saved.')).toHaveCount(1);
  await page.getByRole('button', { name: 'Add a question' }).click();
  await page.getByLabel('Question', { exact: true }).fill('Do I need a laptop?');
  await page.getByLabel('Answer', { exact: true }).fill('Yes, please bring one.');
  await page.getByRole('button', { name: 'Save questions' }).click();
  await expect(page.getByText('Saved.')).toHaveCount(2);
  await page.getByLabel('Contact name').fill('Ravi Patel');
  await page.getByLabel('Mobile number (optional)').fill('98123 45678');
  await expect(page.getByRole('button', { name: 'Save contact' })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'This person agreed to share this number' }).click();
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.getByText('Saved.')).toHaveCount(3);

  await page.reload();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Neha Shah');
  await expect(page.getByLabel('Question', { exact: true })).toHaveValue('Do I need a laptop?');
  await expect(page.getByLabel('Mobile number (optional)')).toHaveValue('9812345678');
  await context.close();

  // Signed out: the sign-in page, not a form that never loads.
  const nobody = await open(browser, 'phone');
  const outside = await nobody.newPage();
  await outside.goto(`/event/${event}/page`);
  await expect(outside.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await nobody.close();

  // Someone who does not run the event gets no form.
  const other = await person(browser, 'student', 22, 'pageoutsider');
  const theirs = await open(browser, 'phone', other.state);
  const refused = await theirs.newPage();
  await refused.goto(`/event/${event}/page`);
  await expect(refused.getByText('Only the people who run this event can change its page.')).toBeVisible();
  await expect(refused.getByLabel('Contact name')).toHaveCount(0);
  await theirs.close();

  await pictures(browser, 'page-edit', [`/event/${event}/page`], owner.state);
  // A computer has the same forms as a section of the staff event page.
  await pictures(browser, 'page-edit-office', [`/event/${event}`], owner.state, async (p) => {
    if ((p.viewportSize()?.width ?? 0) < 800) return;
    await p.getByRole('radio', { name: 'Page details' }).click();
    await expect(p.getByLabel('Contact name')).toHaveValue('Ravi Patel');
  });
});

test('pictures: the agenda and a team member’s own yes or no', async ({ browser }) => {
  const owner = await person(browser, 'faculty', 23, 'agendaowner');
  const member = await person(browser, 'student', 24, 'agendamember');
  const event = sql(`insert into public.events (title, description, venue, starts_at, ends_at, creator_id, creator_role, organizer_name, status, is_verified)
                     select 'Looks Agenda Day ${run}', 'Talks and a workshop.', 'Seminar Hall 2', now() + interval '8 days',
                            now() + interval '8 days 3 hours', '${owner.id}', 'faculty', 'Looks Club ${run}', 'published', true returning id`);
  sql(`insert into public.event_helpers (event_id, user_id, added_by, role) values ('${event}', '${member.id}', '${owner.id}', 'volunteer')`);

  const context = await open(browser, 'phone', owner.state);
  const page = await context.newPage();
  await page.goto(`/event/${event}/page`);
  await page.getByRole('button', { name: 'Add to the agenda' }).click();
  await page.getByRole('button', { name: 'Starts: Choose a time' }).click();
  await page.getByRole('radiogroup', { name: 'Starts: hour' }).getByRole('radio', { name: '10', exact: true }).click();
  await page.getByRole('radiogroup', { name: 'Starts: am or pm' }).getByRole('radio', { name: 'am' }).click();
  await page.getByLabel('What happens').fill('Opening talk');
  await page.getByRole('button', { name: 'Save agenda' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('What happens')).toHaveValue('Opening talk');
  await expect(page.getByRole('button', { name: /^Starts: 10:00/ })).toBeVisible();
  // The person who made the event is not on the team, so has nothing to answer.
  await page.goto(`/event/${event}?view=student`);
  await expect(page.getByText('Opening talk')).toBeVisible();
  await settled(page);
  await expect(page.getByRole('checkbox', { name: 'Show my name on the event page' })).toHaveCount(0);
  await context.close();

  const theirs = await open(browser, 'phone', member.state);
  const mine = await theirs.newPage();
  await mine.goto(`/event/${event}`);
  const name = mine.getByRole('checkbox', { name: 'Show my name on the event page' });
  const number = mine.getByRole('checkbox', { name: 'Show my mobile number to people who registered' });
  await expect(name).not.toBeChecked();
  await expect(number).toHaveCount(0);
  await name.click();
  await expect(name).toBeChecked();
  await expect(number).toBeEnabled();
  await number.click();
  await expect(number).toBeChecked();
  await expect(number).toBeEnabled();
  await mine.reload();
  await expect(name).toBeChecked();
  await expect(number).toBeChecked();
  await expect(mine.getByText('Asha student (you)')).toBeVisible();
  await theirs.close();

  await pictures(browser, 'agenda-edit', [`/event/${event}/page`], owner.state);
  await pictures(browser, 'team-yes', [`/event/${event}`], member.state, async (p) => {
    await p.getByRole('checkbox', { name: 'Show my name on the event page' }).scrollIntoViewIfNeeded();
  });
});
