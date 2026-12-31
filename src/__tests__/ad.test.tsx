import { fireEvent, render, screen } from '@testing-library/react-native';

import AdScreen from '@/app/ad';
import { strings } from '@/lib/strings';

const mockPush = jest.fn();
const mockRefetchQueue = jest.fn();
const mockRefetchClubs = jest.fn();
const mockRefetchEvents = jest.fn();

let mockAccess: Record<string, unknown> = {};
let mockQueueState: Record<string, unknown> = {};
let mockClubsState: Record<string, unknown> = {};
let mockEventsState: Record<string, unknown> = {};

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  Link: ({ children }: { children: unknown }) => children,
}));

// The staff website's approvals page, which this file does not show, reads events.
jest.mock('@/lib/api/events', () => ({ useReviewEvent: jest.fn() }));
jest.mock('@/lib/api/admin', () => ({
  useDepartments: () => ({ data: [{ id: 7, label: 'CSE' }, { id: 9, label: 'Civil' }] }),
}));

jest.mock('@/lib/api/portal', () => ({
  usePortalAccess: () => mockAccess,
  useReviewQueue: () => mockQueueState,
  useClubs: () => mockClubsState,
  useDepartmentEvents: () => mockEventsState,
  useDecide: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));

beforeEach(() => {
  mockPush.mockReset();
  mockRefetchQueue.mockReset();
  mockRefetchClubs.mockReset();
  mockRefetchEvents.mockReset();
  mockAccess = {};
  mockQueueState = {
    isPending: false,
    error: null,
    refetch: mockRefetchQueue,
    data: [{ kind: 'event', id: 'ev-1', title: 'Rust Night', detail: 'Hall 1', requester_name: 'Ravi', created_at: '', overdue: false, department: 'CSE' }],
  };
  mockClubsState = {
    isPending: false,
    error: null,
    refetch: mockRefetchClubs,
    data: [
      { id: 'c1', name: 'Linux Club', description: 'Open source', department_id: 7, status: 'approved' },
      { id: 'c2', name: 'Civil Guild', description: 'Bridges', department_id: 9, status: 'approved' },
    ],
  };
  mockEventsState = {
    isPending: false,
    error: null,
    refetch: mockRefetchEvents,
    data: [{ id: 'ev-2', title: 'AI Lab', starts_at: '2027-01-20T10:00:00Z', status: 'published' }],
  };
});

describe('AD page (/ad)', () => {
  it.each(['student', 'club_lead', 'faculty', 'admin'])('shows no-entry to %s', async (role) => {
    mockAccess = { isAD: false, role, departmentId: null };
    await render(<AdScreen />);
    expect(screen.getByText(strings.ad.noEntry)).toBeTruthy();
    expect(screen.queryByText('Rust Night')).toBeNull();
    expect(screen.queryByText('Linux Club')).toBeNull();
    expect(screen.queryByText('AI Lab')).toBeNull();
  });

  it('shows queue, only the ADs department clubs, Add a club, and department events', async () => {
    mockAccess = { isAD: true, needsDepartment: false, departmentId: 7 };
    await render(<AdScreen />);

    expect(screen.getByText('Department: CSE')).toBeTruthy();
    expect(screen.getByText('Rust Night')).toBeTruthy();
    expect(screen.getByText('Linux Club')).toBeTruthy();
    expect(screen.queryByText('Civil Guild')).toBeNull();
    expect(screen.getByText('AI Lab')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: strings.clubs.add }));
    expect(mockPush).toHaveBeenCalledWith('/manage/add-club');
  });

  it('warns an AD who has no department assigned yet', async () => {
    mockAccess = { isAD: true, needsDepartment: true, departmentId: null };
    await render(<AdScreen />);
    expect(screen.getByText(strings.portal.approverNoDepartment)).toBeTruthy();
    expect(screen.queryByText('Rust Night')).toBeNull();
  });

  it('shows an error and retry when scope RPCs fail', async () => {
    const refetchScopes = jest.fn();
    mockAccess = { isAD: true, needsDepartment: false, scopeError: new Error('network failed'), refetchScopes };
    await render(<AdScreen />);
    expect(screen.queryByText(strings.portal.approverNoDepartment)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: strings.common.retry }));
    expect(refetchScopes).toHaveBeenCalled();
  });

  it('shows all departments for a multi-department AD', async () => {
    mockAccess = { isAD: true, needsDepartment: false, departmentId: 7, departmentIds: [7, 9] };
    await render(<AdScreen />);
    expect(screen.getByText('Department: CSE, Civil')).toBeTruthy();
    expect(screen.getByText('Linux Club')).toBeTruthy();
    expect(screen.getByText('Civil Guild')).toBeTruthy();
  });

  it('handles empty, loading, and error states with retry', async () => {
    mockAccess = { isAD: true, needsDepartment: false, departmentId: 7 };
    mockQueueState = { isPending: false, error: null, refetch: mockRefetchQueue, data: [] };
    mockClubsState = { isPending: false, error: null, refetch: mockRefetchClubs, data: [] };
    mockEventsState = { isPending: false, error: null, refetch: mockRefetchEvents, data: [] };

    await render(<AdScreen />);
    expect(screen.getByText(strings.ad.waitingEmpty)).toBeTruthy();
    expect(screen.getByText(strings.ad.clubsEmpty)).toBeTruthy();
    expect(screen.getByText(strings.ad.eventsEmpty)).toBeTruthy();

    mockQueueState = { isPending: false, error: new Error('network failed'), refetch: mockRefetchQueue, data: undefined };
    await render(<AdScreen />);
    expect(screen.getByText(strings.errors.generic)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: strings.common.retry }));
    expect(mockRefetchQueue).toHaveBeenCalled();
  });
});
