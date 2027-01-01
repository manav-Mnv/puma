import { fireEvent, render, screen } from '@testing-library/react-native';

import CreateScreen from '@/app/(tabs)/create';
import EventDetailScreen from '@/app/event/[id]/index';

const mockRegister = jest.fn();
let mockCanCreate = true;
let mockRole = 'faculty';
let mockFromClub: string | undefined;
let mockClubId: string | null = null;
let mockEventStatus: string = 'published';
let mockCheckingRole = false;
let mockClubs: { id: string; name: string }[] = [];
let mockRegistration: { id?: string; status: string } | null = null;
let mockCheckedIn = false;
let mockSeatLimit: number | null = null;
let mockRegisteredCount = 3;
let mockWaitingCount = 0;
let mockWaitingPosition: number | null = null;

// The staff page has its own tests (office-event.test.tsx).
jest.mock('@/components/office/event', () => ({ OfficeEventPage: () => null }));

let mockRouteId = 'evt-1';
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{`Sent to ${href}`}</Text>;
  },
  Link: ({ href, children }: { href: { params: { id: string } }; children: React.ReactNode }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text accessibilityRole="link" accessibilityLabel={`club ${href.params.id}`}>{children}</Text>;
  },
  useFocusEffect: () => {},
  useNavigation: () => ({ setParams: jest.fn() }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ id: mockRouteId, club: mockFromClub }),
}));

// The page's own sections have their own tests (event-page-content.test.tsx).
jest.mock('@/components/event-page-content', () => ({ EventPageContent: () => null }));

jest.mock('@/lib/api/events', () => ({
  useCanCreateEvents: () => mockCanCreate,
  useEvent: () => ({
    isPending: false,
    data: {
      id: 'evt-1',
      title: 'Swift Workshop',
      venue: 'Seminar Hall 2',
      description: 'Intro to SwiftUI',
      organizer_name: 'Prof. Mehta',
      club_id: mockClubId,
      status: mockEventStatus,
      is_verified: true,
      registered_count: mockRegisteredCount,
      seat_limit: mockSeatLimit,
      waiting_count: mockWaitingCount,
      // Already started, so the organizer can complete it.
      starts_at: '2026-10-01T11:30:00.000Z',
      ends_at: '2026-10-01T13:30:00.000Z',
    },
  }),
  useMyRegistration: () => ({ isPending: false, data: mockRegistration }),
  useWaitingPosition: () => ({ isPending: false, data: mockWaitingPosition }),
  useIsCheckedIn: () => ({ data: mockCheckedIn }),
  useRegister: () => ({ mutate: mockRegister, isPending: false, error: null }),
  useCancelRegistration: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useCancelEvent: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useDownloadRoster: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));

let mockDays: { id: number; day_no: number; label: string | null; starts_at: string; ends_at: string }[] | undefined = [];
let mockDaysError: Error | null = null;
const mockRefetchDays = jest.fn();
jest.mock('@/lib/api/days', () => ({
  useEventDays: () => ({ data: mockDays, error: mockDaysError, refetch: mockRefetchDays }),
}));

let mockIsOrganizer = false;
let mockCanCheckIn = false;
const mockAddHelper = jest.fn();
const mockRemoveHelper = jest.fn();
let mockHelpers: { user_id: string; full_name: string | null; id_ending: string | null; added_at: string }[] = [];
jest.mock('@/lib/api/tickets', () => ({
  useIsEventOrganizer: () => ({ data: mockIsOrganizer }),
  useCanCheckIn: () => ({ data: mockCanCheckIn }),
  useEventHelpers: () => ({ data: mockHelpers, error: null }),
  useAddEventHelper: () => ({ mutate: mockAddHelper, isPending: false, error: null }),
  useRemoveEventHelper: () => ({ mutate: mockRemoveHelper, isPending: false, error: null, variables: undefined }),
}));

jest.mock('@/lib/api/portal', () => ({
  useMyApprovedClubs: () => mockClubs,
  useClubs: () => ({ isPending: false }),
  usePortalAccess: () => ({ isStaff: mockRole !== 'student' }),
}));
jest.mock('@/components/event-wizard', () => ({
  EventWizard: () => {
    const { Text } = jest.requireActual('react-native');
    return <Text>the new event form</Text>;
  },
}));

let mockQuestions: Record<string, unknown>[] = [];
let mockQuestionsError: Error | null = null;
const mockRefetchQuestions = jest.fn();
jest.mock('@/lib/api/questions', () => ({
  useEventQuestions: () => ({
    data: mockQuestionsError ? undefined : mockQuestions,
    error: mockQuestionsError,
    refetch: mockRefetchQuestions,
  }),
  useMyPendingQuestions: () => ({
    data: [{ question_id: 'q9', label: 'Team name', kind: 'short_text', required: true, help: null, options: null }],
  }),
  useAnswerEventQuestions: () => ({ mutate: jest.fn(), isPending: false, isSuccess: false, error: null }),
}));

const mockSaveDetails = jest.fn().mockResolvedValue({});
let mockHasDetails = true;
jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({ isFetching: mockCheckingRole, data: { id: 'u1', is_staff: false } }),
  hasRegistrationDetails: () => mockHasDetails,
  useSaveRegistrationDetails: () => ({ mutateAsync: mockSaveDetails, isPending: false, error: null }),
}));

const mockComplete = jest.fn();
jest.mock('@/lib/api/certificates', () => ({
  useCompleteEvent: () => ({ mutate: mockComplete, isPending: false, data: undefined, error: null }),
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockDays = [];
  mockDaysError = null;
  mockComplete.mockClear();
  mockIsOrganizer = false;
  mockCanCheckIn = false;
  mockAddHelper.mockClear();
  mockRemoveHelper.mockClear();
  mockHelpers = [];
  mockRegister.mockClear();
  mockQuestions = [];
  mockQuestionsError = null;
  mockSaveDetails.mockClear();
  mockHasDetails = true;
  mockCanCreate = true;
  mockRegistration = null;
  mockCheckedIn = false;
  mockClubId = null;
  mockEventStatus = 'published';
  mockSeatLimit = null;
  mockRegisteredCount = 3;
  mockWaitingCount = 0;
  mockWaitingPosition = null;
});

describe('CreateScreen', () => {
  beforeEach(() => {
    mockRouteId = '';
  });
  afterAll(() => {
    mockRouteId = 'evt-1';
  });

  afterEach(() => {
    mockCanCreate = true;
    mockRole = 'faculty';
    mockCheckingRole = false;
    mockClubs = [];
    mockFromClub = undefined;
  });

  it('sends students back to Explore', async () => {
    mockCanCreate = false;
    mockRole = 'student';
    await render(<CreateScreen />);
    expect(screen.getByText('Sent to /')).toBeTruthy();
    expect(screen.queryByText('the new event form')).toBeNull();
  });

  it('waits for the fresh role before it sends anyone back', async () => {
    mockCanCreate = false;
    mockRole = 'student';
    mockCheckingRole = true;
    await render(<CreateScreen />);
    expect(screen.queryByText('Sent to /')).toBeNull();
    expect(screen.queryByText('the new event form')).toBeNull();
  });

  it('opens the form for a club lead with an approved club', async () => {
    mockCanCreate = false;
    mockRole = 'club_lead';
    mockClubs = [{ id: 'c1', name: 'Robotics Club' }];
    await render(<CreateScreen />);
    expect(screen.getByText('the new event form')).toBeTruthy();
  });

  it('tells a club lead without an approved club what is missing', async () => {
    mockCanCreate = false;
    mockRole = 'club_lead';
    await render(<CreateScreen />);
    expect(screen.getByText(/once you’re on a club’s team/)).toBeTruthy();
    expect(screen.queryByText('the new event form')).toBeNull();
  });
});

describe('EventDetailScreen', () => {
  it('links the host to the club’s page only when a club runs the event', async () => {
    await render(<EventDetailScreen />);
    expect(screen.queryByRole('link', { name: /^club / })).toBeNull();
    mockClubId = 'c1';
    await render(<EventDetailScreen />);
    expect(screen.getByRole('link', { name: 'club c1' })).toBeTruthy();
    mockClubId = null;
  });

  it('shows a verified event and registers in one tap', async () => {
    await render(<EventDetailScreen />);
    expect(screen.getByText('Swift Workshop')).toBeTruthy();
    expect(screen.getByLabelText(/Verified/)).toBeTruthy();
    expect(screen.getByText('3 going')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'I’m going' }));
    expect(mockRegister).toHaveBeenCalledWith('evt-1', expect.anything());
  });

  it('asks for missing registration details once, then registers automatically', async () => {
    mockHasDetails = false;
    await render(<EventDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'I’m going' }));
    expect(mockRegister).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Course / program'), 'B.Tech CSE');
    await fireEvent.press(screen.getAllByRole('radio', { name: '1' })[0]);
    await fireEvent.press(screen.getAllByRole('radio', { name: '1' })[1]);
    await fireEvent.press(screen.getByRole('radio', { name: 'Hosteller' }));
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '9876543210');
    await fireEvent.press(screen.getByRole('button', { name: 'Save and register' }));

    expect(mockSaveDetails).toHaveBeenCalledWith({
      course: 'B.Tech CSE',
      year: 1,
      semester: 1,
      phone: '9876543210',
      residence: 'hosteller',
    });
    expect(mockRegister).toHaveBeenCalledWith('evt-1');
  });

  it('shows "Scan tickets" only to the organizer', async () => {
    await render(<EventDetailScreen />);
    expect(screen.queryByRole('button', { name: 'Scan tickets' })).toBeNull();
    mockIsOrganizer = true;
    await render(<EventDetailScreen />);
    expect(screen.getByRole('button', { name: 'Scan tickets' })).toBeTruthy();
  });

  it('shows only "Scan tickets" to a helper, without organizer tools', async () => {
    mockIsOrganizer = false;
    mockCanCheckIn = true;
    await render(<EventDetailScreen />);
    expect(screen.getByRole('button', { name: 'Scan tickets' })).toBeTruthy();
    expect(screen.getByText('You’re a check-in helper for this event.')).toBeTruthy();
    expect(screen.queryByText('Run this event')).toBeNull();
    expect(screen.queryByText('Helpers')).toBeNull();
  });

  it('lets the host add and remove helpers', async () => {
    mockIsOrganizer = true;
    mockHelpers = [{ user_id: 'h1', full_name: 'Helper One', id_ending: '0001', added_at: '2026-10-01T10:00:00Z' }];
    await render(<EventDetailScreen />);
    expect(screen.getByText('Helper One')).toBeTruthy();
    expect(screen.getByText('1 of 10 helpers')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Helper student ID'), '25UG200002');
    await fireEvent.press(screen.getByRole('button', { name: 'Add helper' }));
    expect(mockAddHelper).toHaveBeenCalledWith('25UG200002', expect.anything());

    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    expect(mockRemoveHelper).toHaveBeenCalledWith('h1');
  });

  it('asks the organizer to confirm before completing the event', async () => {
    mockIsOrganizer = true;
    await render(<EventDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Mark event complete' }));
    expect(mockComplete).not.toHaveBeenCalled();
    expect(screen.getByText(/Everyone checked in will get a certificate/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, complete and issue certificates' }));
    expect(mockComplete).toHaveBeenCalledTimes(1);
  });

  it('warns when completing before scheduled end time and hides check-in tools once completed', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-01T12:00:00.000Z'));
    mockIsOrganizer = true;
    await render(<EventDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Mark event complete' }));
    expect(screen.getByText(/scheduled end time hasn’t passed yet/i)).toBeTruthy();

    mockEventStatus = 'completed';
    await render(<EventDetailScreen />);
    expect(screen.queryByRole('button', { name: 'Scan tickets' })).toBeNull();
    expect(screen.queryByText('Show check-in screen')).toBeNull();
  });

  it('shows the registered state instead of the register button', async () => {
    mockRegistration = { id: 'reg-1', status: 'registered' };
    await render(<EventDetailScreen />);
    expect(screen.getByText('✓ You’re going')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'I’m going' })).toBeNull();
    expect(screen.getByRole('button', { name: 'I can’t make it' })).toBeTruthy();
  });

  it('asks a newly added question only of someone going or waiting, while the event is open', async () => {
    const asked = 'The host added a question. Please answer it.';
    await render(<EventDetailScreen />);
    expect(screen.queryByText(asked)).toBeNull();

    for (const status of ['registered', 'waiting']) {
      mockRegistration = { id: 'reg-1', status };
      await render(<EventDetailScreen />);
      expect(screen.getByText(asked)).toBeTruthy();
    }

    mockEventStatus = 'completed';
    await render(<EventDetailScreen />);
    expect(screen.queryByText(asked)).toBeNull();
  });

  it('hides cancel once the student has checked in', async () => {
    mockRegistration = { id: 'reg-1', status: 'registered' };
    mockCheckedIn = true;
    await render(<EventDetailScreen />);
    expect(screen.getByText('✓ Checked in')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'I can’t make it' })).toBeNull();
  });

  it('shows a pending approval note while club edits wait for the AD', async () => {
    mockRegistration = { id: 'reg-1', status: 'registered' };
    mockEventStatus = 'pending';
    await render(<EventDetailScreen />);
    expect(screen.getByText(/Waiting for approval again/)).toBeTruthy();
  });

  it('shows seats left when a seat limit is set', async () => {
    mockSeatLimit = 15;
    mockRegisteredCount = 3;
    await render(<EventDetailScreen />);
    expect(screen.getByText('12 seats left')).toBeTruthy();
  });

  it('switches to waiting list button when full, and shows position + leave button when waiting', async () => {
    mockSeatLimit = 50;
    mockRegisteredCount = 50;
    mockWaitingCount = 7;
    mockIsOrganizer = true;
    await render(<EventDetailScreen />);
    expect(screen.getByText('50 of 50 seats, 7 waiting')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Join the waiting list' })).toBeTruthy();

    mockIsOrganizer = false;
    mockRegistration = { status: 'waiting' };
    mockWaitingPosition = 3;
    await render(<EventDetailScreen />);
    expect(screen.getByText('You are number 3 in the line')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Leave the line' })).toBeTruthy();
  });
});

describe('registering when the host asks questions', () => {
  const question = (id: string, kind: string, label: string, required: boolean, options: string[] | null = null) => ({
    id,
    kind,
    label,
    required,
    options,
    help: null,
    archived_at: null,
  });

  it('shows the questions first, and sends nothing while a required one is blank', async () => {
    mockQuestions = [question('q1', 'short_text', 'Team name', true), question('q2', 'long_text', 'Notes', false)];
    await render(<EventDetailScreen />);
    expect(screen.queryByLabelText('Team name (required)')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'I’m going' }));
    expect(screen.getByLabelText('Team name (required)')).toBeTruthy();
    expect(mockRegister).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'I’m going' }));
    expect(screen.getByText(/Answer this to register: Team name/)).toBeTruthy();
    expect(mockRegister).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Team name (required)'), '  Byte Me ');
    await fireEvent.press(screen.getByRole('button', { name: 'I’m going' }));
    expect(mockRegister).toHaveBeenCalledWith(
      { eventId: 'evt-1', answers: { q1: 'Byte Me' } },
      expect.anything(),
    );
  });

  it('takes choices and ticks, and asks the same before the waiting list', async () => {
    mockSeatLimit = 3;
    mockQuestions = [
      question('q1', 'single_choice', 'Size', true, ['S', 'M']),
      question('q2', 'multiple_choice', 'Days', true, ['Mon', 'Tue']),
      question('q3', 'checkbox', 'I will bring a laptop', true),
    ];
    await render(<EventDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Join the waiting list' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'M' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Tue' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'I will bring a laptop (required)' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Join the waiting list' }));
    expect(mockRegister).toHaveBeenCalledWith(
      { eventId: 'evt-1', answers: { q1: 'M', q2: ['Tue'], q3: true } },
      expect.anything(),
    );
  });

  it('never registers without the questions when they fail to load', async () => {
    mockQuestionsError = new Error('offline');
    await render(<EventDetailScreen />);
    expect(screen.getByText(/questions did not load/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I’m going' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(mockRefetchQuestions).toHaveBeenCalled();
    expect(mockRegister).not.toHaveBeenCalled();
  });
});

describe('an event with several days', () => {
  it('shows every day with its time and name', async () => {
    mockDays = [
      { id: 1, day_no: 1, label: 'Build', starts_at: '2026-10-01T04:30:00.000Z', ends_at: '2026-10-01T06:30:00.000Z' },
      { id: 2, day_no: 2, label: null, starts_at: '2026-10-02T04:30:00.000Z', ends_at: '2026-10-02T06:30:00.000Z' },
    ];
    await render(<EventDetailScreen />);
    expect(screen.getByText(/Thu, 1 Oct – Fri, 2 Oct · 2 days/)).toBeTruthy();
    expect(screen.getByText('Day 1 · Build')).toBeTruthy();
    expect(screen.getByText('Day 2')).toBeTruthy();
    expect(screen.getAllByText(/10:00.*12:00.*IST/)).toHaveLength(2);
  });

  it('says nothing about days for a one-day event', async () => {
    mockDays = [
      { id: 1, day_no: 1, label: null, starts_at: '2026-10-01T11:30:00.000Z', ends_at: '2026-10-01T13:30:00.000Z' },
    ];
    await render(<EventDetailScreen />);
    expect(screen.queryByText('Day 1')).toBeNull();
    expect(screen.queryByText(/days/)).toBeNull();
  });

  it('says when the days could not load, and tries again', async () => {
    mockDays = undefined;
    mockDaysError = new Error('offline');
    await render(<EventDetailScreen />);
    expect(screen.getByText('Could not load the days.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(mockRefetchDays).toHaveBeenCalled();
  });
});
