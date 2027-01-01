import { fireEvent, render, screen } from '@testing-library/react-native';

import ProfileRoute from '@/app/(tabs)/profile';
import { OfficeLook } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

let mockTitle: { title: string; place: string | null } = { title: '', place: null };
let mockProfile: object = {};
const mockSignOut = jest.fn();

jest.mock('@/hooks/use-staff-menu', () => ({ useStaffMenu: () => ({ items: [], waiting: 0, ...mockTitle }) }));
jest.mock('@/lib/api/auth', () => ({
  useSignOut: () => ({ mutate: mockSignOut, isPending: false }),
  useDeleteMyAccount: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false, error: null }),
}));
jest.mock('@/lib/api/inbox', () => ({ useUnreadCount: () => 0 }));
jest.mock('@/lib/api/profile', () => ({ useMyProfile: () => mockProfile }));
jest.mock('@/lib/api/badges', () => ({ useMyBadges: () => ({ isPending: false, titles: [], months: [] }), useMyPoints: () => ({}) }));
jest.mock('@/lib/api/portal', () => ({
  useLinkParulEmail: () => ({ mutate: jest.fn(), isPending: false, error: null, isSuccess: false }),
  usePortalAccess: () => ({ isAD: false, isStaff: true }),
}));

const t = strings.office.profile;
const person = {
  id: 'u1',
  full_name: 'Prof Mehta',
  staff_mis_id: '12345',
  student_id: null,
  parul_email: 'mehta@paruluniversity.ac.in',
  verification_status: 'verified',
};
const open = () =>
  render(
    <OfficeLook value>
      <ProfileRoute />
    </OfficeLook>,
  );

beforeEach(() => {
  mockTitle = { title: strings.office.roles.ad, place: 'CSE' };
  mockProfile = { data: person, error: null };
  mockSignOut.mockClear();
});

it('shows who you are and what your role may do', async () => {
  await open();
  expect(screen.getByRole('header', { name: 'Prof Mehta' })).toBeTruthy();
  expect(screen.getByText('Department admin, CSE')).toBeTruthy();
  expect(screen.getByText('12345')).toBeTruthy();
  for (const line of t.abilities.ad) expect(screen.getByText(line)).toBeTruthy();
  expect(screen.getByRole('switch', { name: strings.profile.darkMode })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: strings.profile.signOut }));
  expect(mockSignOut).toHaveBeenCalled();
});

it('claims no abilities before the role is known', async () => {
  mockTitle = { title: '', place: null };
  await open();
  expect(screen.queryByText(t.can)).toBeNull();
  expect(screen.queryByText(strings.link.title)).toBeNull();
});

it('lets an unverified person link their Parul email', async () => {
  mockProfile = { data: { ...person, verification_status: 'unverified' }, error: null };
  await open();
  expect(screen.getByText(strings.link.title)).toBeTruthy();
});
