import { fireEvent, render, screen } from '@testing-library/react-native';

import ProfileScreen from '@/app/(tabs)/profile';
import type { ScopedRole } from '@/lib/api/platform.types';
import { strings } from '@/lib/strings';
import { t51Rest } from '@/lib/strings/t51-rest';

const mockRefetch = jest.fn();
let mockActivity: Record<string, unknown> = {};
let mockRoles: ScopedRole[] = [];

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  router: { push: jest.fn() },
}));
jest.mock('@/components/pile', () => ({ Pile: () => null }));
jest.mock('@/lib/api/auth', () => ({
  useDeleteMyAccount: () => ({ mutate: jest.fn(), reset: jest.fn() }),
  useSignOut: () => ({ mutate: jest.fn() }),
}));
jest.mock('@/lib/api/badges', () => ({ useMyBadges: () => ({ titles: [], isPending: false }) }));
jest.mock('@/lib/api/certificates', () => ({
  useMyCertificates: () => ({ data: [], isPending: false, error: null, refetch: jest.fn() }),
}));
jest.mock('@/lib/api/days', () => ({ useMyActivityEvents: () => mockActivity }));
jest.mock('@/lib/api/inbox', () => ({ useUnreadCount: () => 0 }));
jest.mock('@/lib/api/portal', () => ({
  useLinkParulEmail: () => ({ mutate: jest.fn() }),
  usePortalAccess: () => ({}),
}));
jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({
    data: { id: 'u1', full_name: 'Sam Shah', verification_status: 'verified' },
    isPending: false, error: null, refetch: jest.fn(),
  }),
}));
jest.mock('@/lib/api/roles', () => ({
  useMyRoles: () => ({ data: mockRoles, isPending: false, error: null, refetch: jest.fn() }),
}));

const t = t51Rest.studentRecord;
const exportButton = () => screen.getByRole('button', { name: t.exportButton });

beforeEach(() => {
  jest.clearAllMocks();
  mockActivity = { data: [], isPending: false, error: null, refetch: mockRefetch };
  mockRoles = [];
});

it('shows a retry instead of an empty record when a load fails, and blocks export', async () => {
  mockActivity = { data: undefined, isPending: false, error: new Error('offline'), refetch: mockRefetch };
  await render(<ProfileScreen />);
  expect(screen.queryByText(t.liveEmptyEvents)).toBeNull();
  expect(exportButton()).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: strings.common.retry }));
  expect(mockRefetch).toHaveBeenCalled();
});

it('keeps export off while loading and turns it on once loaded', async () => {
  mockActivity = { data: undefined, isPending: true, error: null, refetch: mockRefetch };
  const view = await render(<ProfileScreen />);
  expect(exportButton()).toBeDisabled();
  mockActivity = { data: [], isPending: false, error: null, refetch: mockRefetch };
  await view.rerender(<ProfileScreen />);
  expect(screen.getByText(t.liveEmptyEvents)).toBeTruthy();
  expect(exportButton()).toBeEnabled();
});

it('labels current roles by role and scope', async () => {
  const role = (r: ScopedRole['role'], scope_type: ScopedRole['scope_type']): ScopedRole =>
    ({ role: r, scope_type, scope_id: `${r}-${scope_type}`, scope_name: scope_type, is_team_lead: false });
  mockRoles = [role('event_admin', 'event'), role('admin', 'institute'), role('admin', 'department')];
  await render(<ProfileScreen />);
  await fireEvent.press(screen.getAllByText(t.tabRoles).at(-1)!);
  expect(screen.getByText(t.roleEventAdmin)).toBeTruthy();
  expect(screen.getByText(t.roleInstituteAdmin)).toBeTruthy();
  expect(screen.getByText(t.roleDepartmentAdmin)).toBeTruthy();
  expect(screen.queryByText(/^Club/)).toBeNull();
});
