import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import ProfileRoute from '@/app/(tabs)/profile';
import { strings } from '@/lib/strings';

let mockProfile: Record<string, unknown>;
let mockPoints: { data?: number; error: Error | null };
let mockMonths: { key: string; titles: string[] }[];
let mockBadgeError: Error | null;

jest.mock('@/lib/api/badges', () => ({
  useMyBadges: () => ({ isPending: false, error: mockBadgeError, months: mockMonths, titles: mockMonths.flatMap((m) => m.titles) }),
  useMyPoints: () => mockPoints,
}));
jest.mock('@/lib/api/profile', () => ({ useMyProfile: () => ({ data: mockProfile, error: null }) }));
jest.mock('@/lib/api/auth', () => ({ useSignOut: () => ({ mutate: jest.fn(), isPending: false }) }));
jest.mock('@/lib/api/inbox', () => ({ useUnreadCount: () => 0 }));
jest.mock('@/lib/api/portal', () => ({ usePortalAccess: () => ({}) }));
jest.mock('@/components/pile', () => ({ Pile: () => null }));
jest.mock('@/components/office/profile', () => ({ OfficeProfile: () => null }));
jest.mock('@/components/account', () => ({
  DarkModeRow: () => null,
  DeleteAccountSection: () => null,
  LinkParulEmail: () => null,
}));
jest.mock('@/components/legal', () => ({ LegalLinks: () => null }));
jest.mock('@/components/list-row', () => ({ ListRow: () => null }));

const renderProfile = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ProfileRoute />
    </QueryClientProvider>,
  );

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2027-01-15T10:00:00Z') });
  mockProfile = { id: 'me', full_name: 'Test Student', student_id: '2503031460001', is_staff: false };
  mockPoints = { data: 23, error: null };
  mockBadgeError = null;
  mockMonths = [
    { key: '2027-01', titles: ['Code Sprint'] },
    { key: '2026-12', titles: ['Garba Night', 'Robotics Day'] },
  ];
});
afterEach(() => jest.useRealTimers());

describe('profile badges', () => {
  it('shows this month first, then another month or all of them', async () => {
    await renderProfile();
    expect(screen.getByText('1 badge')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'December 2026' }));
    expect(screen.getByText('2 badges')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: strings.profile.allBadges }));
    expect(screen.getByText('3 badges')).toBeTruthy();
  });

  it('says this month is empty when the badges are older', async () => {
    mockMonths = [{ key: '2027-01', titles: [] }, mockMonths[1]];
    await renderProfile();
    expect(screen.getByText(strings.profile.noneThisMonth)).toBeTruthy();
    expect(screen.queryByText(strings.profile.first)).toBeNull();
  });

  it('offers no months before the first badge', async () => {
    mockMonths = [{ key: '2027-01', titles: [] }];
    await renderProfile();
    expect(screen.getByText(strings.profile.first)).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('offers every month that has a badge', async () => {
    mockMonths = [1, 2, 3, 4, 5, 6].map((n) => ({ key: `2026-0${n}`, titles: [`Event ${n}`] }));
    await renderProfile();
    expect(screen.getByRole('radio', { name: 'June 2026' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'January 2026' })).toBeTruthy();
  });

  it('says when the badges could not be loaded, not none', async () => {
    mockBadgeError = new Error('boom');
    mockMonths = [{ key: '2027-01', titles: [] }];
    await renderProfile();
    expect(screen.getByText(strings.profile.badgesFailed)).toBeTruthy();
    expect(screen.queryByText('0 badges')).toBeNull();
    expect(screen.queryByText(strings.profile.first)).toBeNull();
  });

  it('keeps the points it has when a refresh fails', async () => {
    mockPoints = { data: 23, error: new Error('offline') };
    await renderProfile();
    expect(screen.getByText('23 points')).toBeTruthy();
  });

  it('shows the points of a student', async () => {
    await renderProfile();
    expect(screen.getByText('23 points')).toBeTruthy();
  });

  it('shows no points to staff, who earn none', async () => {
    mockProfile = { id: 'me', full_name: 'Test Faculty', student_id: null, is_staff: true };
    await renderProfile();
    expect(screen.queryByText(/points?$/)).toBeNull();
  });

  it('says when the points could not be loaded, not zero', async () => {
    mockPoints = { error: new Error('boom') };
    await renderProfile();
    expect(screen.getByText(strings.profile.pointsFailed)).toBeTruthy();
    expect(screen.queryByText('0 points')).toBeNull();
  });
});
