import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import EventRegistrationsScreen from '@/app/event/[id]/registrations';
import ReviewEventDossierScreen from '@/app/manage/review/[id]';
import { shareCsv } from '@/lib/csv';
import { strings } from '@/lib/strings';
import { t50Admin } from '@/lib/strings/t50-admin';

const mockExport = jest.fn();
let mockRoster: Record<string, unknown>;
let mockQuestions: Record<string, unknown>;
let mockTeam: Record<string, unknown>;

const mockLoaded = (data: unknown) => ({ data, isPending: false, isError: false, error: null, refetch: jest.fn() });
const mockFailed = () => ({ ...mockLoaded(undefined), isError: true, error: new Error('boom') });
const mockLoading = () => ({ ...mockLoaded(undefined), isPending: true });

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ id: 'event-1' }),
}));
jest.mock('@/lib/csv', () => ({ ...jest.requireActual('@/lib/csv'), shareCsv: jest.fn() }));
jest.mock('@/lib/api/days', () => ({ useEventDays: () => mockLoaded([]) }));
jest.mock('@/lib/api/events', () => ({
  useEvent: () => mockLoaded({ title: 'Workshop' }),
  useReviewEvent: () => mockLoaded({ id: 'event-1', title: 'Workshop', status: 'pending', creator_id: 'other' }),
}));
jest.mock('@/lib/api/portal', () => ({
  usePortalAccess: () => ({ isSuperAdmin: false }),
  useClubs: () => mockLoaded([]),
  useDecide: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));
jest.mock('@/lib/api/profile', () => ({ useMyProfile: () => mockLoaded({ id: 'me' }) }));
jest.mock('@/lib/api/roles', () => ({
  useCanSeeRegistrations: () => mockLoaded(true),
  useCanReviewEvent: () => mockLoaded(true),
  useMyRoles: () => mockLoaded([]),
  useEventTeam: () => mockTeam,
}));
jest.mock('@/lib/api/tickets', () => ({ useIsEventOrganizer: () => mockLoaded(true) }));
jest.mock('@/lib/api/questions', () => ({
  useEventQuestions: () => mockQuestions,
  useAllEventRegistrations: () => mockRoster,
  useExportEventRegistrations: () => ({ mutateAsync: mockExport }),
}));

const person = (n: number) => ({
  user_id: `u${n}`,
  full_name: `Person ${n}`,
  is_guest: false,
  status: n > 55 ? 'waiting' : 'registered',
  days_attended: [],
  answers: {},
});

const exportButton = () => screen.getByRole('button', { name: t50Admin.registrations.downloadCsv });
const approveButton = () => screen.getByRole('button', { name: t50Admin.review.approve });

beforeEach(() => {
  jest.clearAllMocks();
  mockExport.mockReset();
  mockRoster = mockLoaded(Array.from({ length: 60 }, (_, i) => person(i + 1)));
  // The export returns what the database has now.
  mockExport.mockResolvedValue(mockRoster.data);
  mockQuestions = mockLoaded([]);
  mockTeam = mockLoaded([]);
});

describe('registrations', () => {
  it('counts and filters every row and exports only the filtered ones', async () => {
    await render(<EventRegistrationsScreen />);
    expect(screen.getByText(t50Admin.registrations.summary(60, 60, 55, 5))).toBeTruthy();

    await fireEvent.press(screen.getByText(t50Admin.registrations.statusOptions.waiting, { exact: true }));
    expect(screen.getByText(t50Admin.registrations.summary(5, 60, 55, 5))).toBeTruthy();

    await fireEvent.press(exportButton());
    await waitFor(() => expect(shareCsv).toHaveBeenCalled());
    const csv = jest.mocked(shareCsv).mock.calls[0][1];
    expect(csv).toContain('Person 60');
    expect(csv).not.toContain('Person 55');
    expect(mockExport).toHaveBeenCalled();
    // Rendering 50 cards is slow when every suite runs at once.
  }, 30000);

  it('disables export while questions load', async () => {
    mockQuestions = mockLoading();
    await render(<EventRegistrationsScreen />);
    expect(exportButton()).toBeDisabled();
  });

  it('offers a retry and disables export when questions fail', async () => {
    mockQuestions = mockFailed();
    await render(<EventRegistrationsScreen />);
    expect(exportButton()).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: strings.common.retry }));
    expect(mockQuestions.refetch).toHaveBeenCalled();
  });
});

describe('event review', () => {
  it('enables approve once everything has loaded', async () => {
    await render(<ReviewEventDossierScreen />);
    expect(approveButton()).toBeEnabled();
  });

  it('disables approve while the team loads', async () => {
    mockTeam = mockLoading();
    await render(<ReviewEventDossierScreen />);
    expect(approveButton()).toBeDisabled();
  });

  it('disables approve and offers a retry when the team fails', async () => {
    mockTeam = mockFailed();
    await render(<ReviewEventDossierScreen />);
    expect(approveButton()).toBeDisabled();
    expect(screen.queryByText(t50Admin.review.teamEmpty)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: strings.common.retry }));
    expect(mockTeam.refetch).toHaveBeenCalled();
  });
});
