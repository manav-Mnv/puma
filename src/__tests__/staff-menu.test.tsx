import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Dimensions, Platform, Text, TextInput } from 'react-native';

import { OfficeFrame } from '@/components/office-menu';
import { MenuPaint } from '@/constants/theme';
import type { ScopedRole } from '@/lib/api/platform.types';
import { currentHref, staffMenu, staffTitle } from '@/lib/staff-menu';
import { strings } from '@/lib/strings';

let mockPath = '/';
let mockRole: string | null = 'super_admin';
let mockRoles: ScopedRole[] | undefined = [];
jest.mock('expo-router', () => {
  const { cloneElement } = jest.requireActual('react');
  return {
    usePathname: () => mockPath,
    Link: ({ href, children }: { href: string; children: React.ReactElement }) => cloneElement(children, { href }),
  };
});
let mockQueue: unknown[] = [];
let mockQueueAsked: boolean[] = [];
jest.mock('@/lib/api/portal', () => ({
  useReviewQueue: (enabled: boolean) => {
    mockQueueAsked.push(enabled);
    return { data: enabled ? mockQueue : undefined };
  },
}));
jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({ data: mockRole ? { role: mockRole, onboarded_at: '2026-01-01' } : undefined }),
}));
jest.mock('@/lib/api/roles', () => ({ useMyRoles: () => ({ data: mockRoles }) }));

const row = (role: ScopedRole['role'], scope_id: string | null = null, scope_name: string | null = null): ScopedRole => ({
  role,
  scope_type: role === 'club_admin' ? 'club' : 'event',
  scope_id,
  scope_name,
  is_team_lead: false,
});
const hrefs = (role: string, roles: ScopedRole[] = [], wideWebsite = true) =>
  staffMenu({ wideWebsite, role, roles }).map((item) => item.href);

describe('which pages each role gets', () => {
  const helper = ['/', '/clubs', '/tickets', '/profile'];
  it.each([
    ['volunteer', 'student', [row('volunteer')], helper],
    ['coordinator', 'student', [row('coordinator')], helper],
    ['assigned organiser', 'student', [row('event_admin')], helper],
    ['faculty', 'faculty', [], ['/', '/create', '/clubs', '/tickets', '/profile']],
    ['club organiser', 'club_lead', [row('club_admin', 'c1')], ['/', '/create', '/club/c1', '/clubs', '/tickets', '/profile']],
    ['department admin', 'ad', [], ['/', '/ad', '/create', '/clubs', '/tickets', '/profile']],
    [
      'university admin',
      'admin',
      [row('admin')],
      ['/', '/manage', '/create', '/clubs', '/admin/roles', '/super', '/tickets', '/profile'],
    ],
    [
      'institute admin',
      'ad',
      [{ ...row('admin', '1'), scope_type: 'institute' }],
      ['/', '/ad', '/create', '/clubs', '/super', '/tickets', '/profile'],
    ],
    [
      'super admin',
      'super_admin',
      [row('super_admin')],
      ['/', '/manage', '/create', '/clubs', '/admin/roles', '/super', '/admin/log', '/tickets', '/profile'],
    ],
  ] as const)('%s', (_name, role, roles, expected) => {
    expect(hrefs(role, [...roles])).toEqual(expected);
  });

  it('gives several roles the union, one entry per club', () => {
    const roles = [row('club_admin', 'c1', 'Robots'), row('club_admin', 'c2', 'Drama'), row('volunteer')];
    expect(hrefs('ad', roles)).toEqual(['/', '/ad', '/create', '/club/c1', '/club/c2', '/clubs', '/tickets', '/profile']);
    const clubs = staffMenu({ wideWebsite: true, role: 'ad', roles }).filter((item) => item.key === 'myClub');
    expect(clubs.map((item) => item.club)).toEqual(['Robots', 'Drama']);
  });

  it('student sees no menu', () => {
    expect(hrefs('student')).toEqual([]);
  });

  it('a narrow window sees no menu', () => {
    expect(hrefs('super_admin', [], false)).toEqual([]);
  });

  it('shows staff the menu at once, and students only with their roles', () => {
    expect(staffMenu({ wideWebsite: true, role: undefined, roles: [] })).toEqual([]);
    expect(staffMenu({ wideWebsite: true, role: 'student', roles: undefined })).toEqual([]);
    expect(staffMenu({ wideWebsite: true, role: 'faculty', roles: undefined }).map((item) => item.href)).toEqual(
      hrefs('faculty')
    );
  });
});

describe('the title', () => {
  const admin = (scope_type: ScopedRole['scope_type'], scope_name: string): ScopedRole => ({
    ...row('admin', '1', scope_name),
    scope_type,
  });

  it('names an institute admin, also one who is a department admin too', () => {
    const institute = admin('institute', 'PIT');
    const department = admin('department', 'CSE');
    expect(staffTitle('ad', [institute])).toEqual({ title: 'Institute admin', place: 'PIT' });
    expect(staffTitle('ad', [department, institute])).toEqual({ title: 'Institute admin', place: 'PIT' });
    expect(staffTitle('ad', [department])).toEqual({ title: 'Department admin', place: 'CSE' });
  });

  it('does not guess an admin title before the roles arrive', () => {
    expect(staffTitle('ad', undefined)).toEqual({ title: '', place: null });
    expect(staffTitle('faculty', undefined)).toEqual({ title: 'Faculty', place: null });
  });
});

describe('the marked item', () => {
  const items = staffMenu({ wideWebsite: true, role: 'super_admin', roles: [row('club_admin', 'mine')] });
  it.each([
    ['/', '/'],
    ['/event/e1/edit', '/'],
    ['/manage', '/manage'],
    ['/manage/add-club', '/clubs'],
    ['/clubs', '/clubs'],
    ['/club/other', '/clubs'],
    ['/club/other/team', '/clubs'],
    ['/club/mine', '/club/mine'],
    ['/club/mine/team', '/club/mine'],
    ['/admin/log', '/admin/log'],
    ['/inbox', undefined],
  ])('%s', (path, expected) => {
    expect(currentHref(path, items)).toBe(expected);
  });
});

/** Keeps what was typed, like a half-filled form. */
function Form() {
  const [text, setText] = useState('');
  return <TextInput accessibilityLabel="Title" value={text} onChangeText={setText} />;
}

const resize = (width: number) =>
  act(() => Dimensions.set({ window: { ...Dimensions.get('window'), width, height: 800 } }));

describe('the menu on screen', () => {
  const page = () => (
    <OfficeFrame>
      <Text>the page</Text>
      <Form />
    </OfficeFrame>
  );
  const show = () => render(page());

  beforeEach(async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await resize(1280);
    mockPath = '/';
    mockRole = 'super_admin';
    mockRoles = [row('super_admin')];
    mockQueue = [];
    mockQueueAsked = [];
  });
  afterEach(() => jest.restoreAllMocks());

  it('has a labelled link per page and marks the current one', async () => {
    mockPath = '/admin/log';
    await show();
    const log = screen.getByLabelText('Change log'); // getByRole is too slow for CI's first render
    expect(log.props.accessibilityRole ?? log.props.role).toBe('link');
    expect(log.props['aria-current']).toBe('page');
    expect(log.props.href).toBe('/admin/log');
    expect(screen.getByLabelText('Events').props['aria-current']).toBeUndefined();
    for (const name of ['New event', 'My profile', 'Approvals']) expect(screen.getByLabelText(name)).toBeTruthy();
    expect(screen.getByText(strings.office.roles.super_admin)).toBeTruthy();
    expect(screen.getByText('the page')).toBeTruthy();
  }, 20_000); // the first render of the file also loads React Native

  it('calls an event admin an Organiser', async () => {
    mockRole = 'student';
    mockRoles = [row('event_admin', 'e1', 'Robot night')];
    await show();
    expect(screen.getByText(strings.office.roles.organiser)).toBeTruthy();
  });

  it('shows how many requests wait for a reviewer', async () => {
    mockQueue = [{}, {}];
    await show();
    expect(screen.getByRole('link', { name: 'Approvals, 2' })).toBeTruthy();
  });

  it('never asks for the queue for someone who does not review', async () => {
    mockRole = 'faculty';
    mockRoles = [];
    await show();
    expect(mockQueueAsked.length).toBeGreaterThan(0);
    expect(mockQueueAsked).not.toContain(true);
  });

  it('starts where the page beside it is still wide', async () => {
    await resize(1107);
    await show();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    await resize(1108);
    expect(screen.getByRole('link', { name: 'Events' })).toBeTruthy();
  });

  it('keeps typed text through a resize', async () => {
    await show();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Robot night');
    await resize(900);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(screen.getByLabelText('Title').props.value).toBe('Robot night');
    await resize(1280);
    expect(screen.getByLabelText('Title').props.value).toBe('Robot night');
  });

  it('keeps typed text when the roles arrive late', async () => {
    mockRole = 'student';
    mockRoles = undefined;
    const { rerender } = await show();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Robot night');
    mockRoles = [row('volunteer')];
    await rerender(page());
    expect(screen.getByRole('link', { name: 'Events' })).toBeTruthy();
    expect(screen.getByLabelText('Title').props.value).toBe('Robot night');
  });

  it.each([
    ['a student', () => ((mockRole = 'student'), (mockRoles = []))],
    ['a student whose roles are not loaded', () => ((mockRole = 'student'), (mockRoles = undefined))],
    ['the native app', () => jest.replaceProperty(Platform, 'OS', 'android')],
    ['the projector screen', () => (mockPath = '/event/e1/display')],
  ])('is absent for %s', async (_name, arrange) => {
    arrange();
    await show();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(screen.getByText('the page')).toBeTruthy();
  });
});

// The menu has its own colours, so its text is checked here (dark-mode.test checks the pages).
it.each(Object.entries(MenuPaint))('%s menu text reaches 4.5:1', (_look, paint) => {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  };
  for (const [text, ground] of [[paint.ink, paint.ground], [paint.ink, paint.hover], [paint.onChosen, paint.chosen]]) {
    expect(ratio(text, ground)).toBeGreaterThanOrEqual(4.5);
  }
});
