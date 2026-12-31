import { render, screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';

import { OfficeFrame } from '@/components/office-menu';
import { MenuPaint } from '@/constants/theme';
import type { ScopedRole } from '@/lib/api/platform.types';
import { staffMenu } from '@/lib/staff-menu';
import { strings } from '@/lib/strings';

let mockPath = '/';
let mockWide = true;
let mockRole: string | null = 'super_admin';
let mockRoles: ScopedRole[] | undefined = [];
jest.mock('expo-router', () => {
  const { cloneElement } = jest.requireActual('react');
  return {
    usePathname: () => mockPath,
    Link: ({ href, children }: { href: string; children: React.ReactElement }) => cloneElement(children, { href }),
  };
});
jest.mock('@/hooks/use-wide', () => ({ useWide: () => mockWide }));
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
  it.each([
    ['volunteer', 'student', [row('volunteer')], ['/', '/tickets', '/profile']],
    ['coordinator', 'student', [row('coordinator')], ['/', '/tickets', '/profile']],
    ['assigned organiser', 'student', [row('event_admin')], ['/', '/tickets', '/profile']],
    ['faculty', 'faculty', [], ['/', '/create', '/profile']],
    ['club organiser', 'club_lead', [row('club_admin', 'c1')], ['/', '/create', '/club/c1', '/tickets', '/profile']],
    ['department admin', 'ad', [], ['/', '/ad', '/create', '/clubs', '/profile']],
    ['university admin', 'admin', [row('admin')], ['/', '/manage', '/admin/roles', '/create', '/clubs', '/profile']],
    [
      'super admin',
      'super_admin',
      [row('super_admin')],
      ['/', '/manage', '/admin/roles', '/create', '/clubs', '/super', '/admin/log', '/profile'],
    ],
  ] as const)('%s', (_name, role, roles, expected) => {
    expect(hrefs(role, [...roles])).toEqual(expected);
  });

  it('gives several roles the union, one entry per club', () => {
    const roles = [row('club_admin', 'c1', 'Robots'), row('club_admin', 'c2', 'Drama'), row('volunteer')];
    expect(hrefs('ad', roles)).toEqual(['/', '/ad', '/create', '/club/c1', '/club/c2', '/clubs', '/profile']);
    const clubs = staffMenu({ wideWebsite: true, role: 'ad', roles }).filter((item) => item.key === 'myClub');
    expect(clubs.map((item) => item.club)).toEqual(['Robots', 'Drama']);
  });

  it('student sees no menu', () => {
    expect(hrefs('student')).toEqual([]);
  });

  it('phone width sees no menu', () => {
    expect(hrefs('super_admin', [], false)).toEqual([]);
  });

  it('shows nothing until the profile and the roles are known', () => {
    expect(staffMenu({ wideWebsite: true, role: undefined, roles: [] })).toEqual([]);
    expect(staffMenu({ wideWebsite: true, role: 'super_admin', roles: undefined })).toEqual([]);
  });
});

describe('the menu on screen', () => {
  const show = () =>
    render(
      <OfficeFrame>
        <Text>the page</Text>
      </OfficeFrame>
    );

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
    mockPath = '/';
    mockWide = true;
    mockRole = 'super_admin';
    mockRoles = [row('super_admin')];
  });
  afterEach(() => jest.restoreAllMocks());

  it('has a labelled link per page and marks the current one', async () => {
    mockPath = '/admin/log';
    await show();
    const log = screen.getByRole('link', { name: strings.office.items.log });
    expect(log.props['aria-current']).toBe('page');
    expect(log.props.href).toBe('/admin/log');
    expect(screen.getByRole('link', { name: strings.office.items.events }).props['aria-current']).toBeUndefined();
    expect(screen.getByText(strings.office.roles.super_admin)).toBeTruthy();
    expect(screen.getByText('the page')).toBeTruthy();
  });

  it('calls an event admin an Organiser', async () => {
    mockRole = 'student';
    mockRoles = [row('event_admin', 'e1', 'Robot night')];
    await show();
    expect(screen.getByText(strings.office.roles.organiser)).toBeTruthy();
  });

  it.each([
    ['a student', () => ((mockRole = 'student'), (mockRoles = []))],
    ['a narrow window', () => (mockWide = false)],
    ['roles not loaded', () => (mockRoles = undefined)],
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
