import { fireEvent, render, screen, within } from '@testing-library/react-native';

import CreateScreen from '@/app/(tabs)/create';
import EditEventScreen from '@/app/event/[id]/edit';
import EventDetailScreen from '@/app/event/[id]/index';

const mockCreate = jest.fn();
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

jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{`Sent to ${href}`}</Text>;
  },
  Link: ({ href, children }: { href: { params: { id: string } }; children: React.ReactNode }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text accessibilityRole="link" accessibilityLabel={`club ${href.params.id}`}>{children}</Text>;
  },
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ id: 'evt-1', club: mockFromClub }),
}));

jest.mock('@/lib/api/events', () => ({
  useCanCreateEvents: () => mockCanCreate,
  useCreateEvent: () => ({ mutate: mockCreate, isPending: false, error: null }),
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
  useRegister: () => ({ mutate: mockRegister, reset: jest.fn(), isPending: false, error: mockRegisterError }),
  useCancelRegistration: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useUpdateEvent: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useCancelEvent: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useDownloadRoster: () => ({ mutate: jest.fn(), isPending: false, error: null }),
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
const mockSaveDetails = jest.fn().mockResolvedValue({});
let mockHasDetails = true;
jest.mock('@/lib/api/profile', () => ({
  useMyProfile: () => ({ isFetching: mockCheckingRole, data: { id: 'u1', is_staff: false } }),
  hasRegistrationDetails: () => mockHasDetails,
  useSaveRegistrationDetails: () => ({ mutateAsync: mockSaveDetails, isPending: false, error: null }),
}));

const mockComplete = jest.fn();
const mockAnswer = jest.fn();
const mockRefetchQuestions = jest.fn().mockResolvedValue({ data: [] });
let mockQuestions: Record<string, unknown>[] | undefined = [];
let mockPending: Record<string, unknown>[] = [];
let mockRegisterError: Error | null = null;
jest.mock('@/lib/api/questions', () => ({
  useEventQuestions: () => ({ data: mockQuestions, isError: !mockQuestions, refetch: mockRefetchQuestions }),
  useMyPendingQuestions: () => ({ data: mockPending, isError: false, refetch: jest.fn() }),
  useAnswerEventQuestions: () => ({ mutate: mockAnswer, reset: jest.fn(), isPending: false, error: null }),
}));

jest.mock('@/lib/api/certificates', () => ({
  useCompleteEvent: () => ({ mutate: mockComplete, isPending: false, data: undefined, error: null }),
}));

beforeEach(() => {
  jest.restoreAllMocks();
  mockComplete.mockClear();
  mockIsOrganizer = false;
  mockCanCheckIn = false;
  mockAddHelper.mockClear();
  mockRemoveHelper.mockClear();
  mockHelpers = [];
  mockCreate.mockClear();
  mockRegister.mockClear();
  mockAnswer.mockClear();
  mockRefetchQuestions.mockClear();
  mockQuestions = [];
  mockPending = [];
  mockRegisterError = null;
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

/** Opens a time field, taps the hour (pm by default) and closes it again. */
async function pickHour(field: string, hour: string) {
  const button = () => screen.getByRole('button', { name: new RegExp(`^${field}: `) });
  await fireEvent.press(button());
  await fireEvent.press(within(screen.getByLabelText(`${field}: hour`)).getByRole('radio', { name: hour }));
  await fireEvent.press(button());
}

describe('CreateScreen', () => {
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
    expect(screen.queryByLabelText('What’s it called?')).toBeNull();
  });

  it('waits for the fresh role before it sends anyone back', async () => {
    mockCanCreate = false;
    mockRole = 'student';
    mockCheckingRole = true;
    await render(<CreateScreen />);
    expect(screen.queryByText('Sent to /')).toBeNull();
    expect(screen.queryByLabelText('What’s it called?')).toBeNull();
  });

  it('lets a club lead send an event for approval', async () => {
    mockCanCreate = false;
    mockRole = 'club_lead';
    mockClubs = [{ id: 'c1', name: 'Robotics Club' }];
    await render(<CreateScreen />);
    expect(screen.getByRole('button', { name: 'Send for approval' })).toBeTruthy();
  });

  it('opens from a club’s page with that club chosen, and the host can still change it', async () => {
    mockFromClub = 'c2';
    mockClubs = [{ id: 'c1', name: 'Robotics Club' }, { id: 'c2', name: 'AI Club' }];
    await render(<CreateScreen />);
    expect(screen.getByRole('radio', { name: 'AI Club' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Myself' }));
    expect(screen.getByRole('radio', { name: 'Myself' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Publish event' })).toBeTruthy();
  });

  it('tells a club lead without an approved club what is missing', async () => {
    mockCanCreate = false;
    mockRole = 'club_lead';
    await render(<CreateScreen />);
    expect(screen.getByText(/once you’re on a club’s team/)).toBeTruthy();
    expect(screen.queryByLabelText('What’s it called?')).toBeNull();
  });

  it('publishes with IST times converted to UTC', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-03T06:00:00Z'));
    await render(<CreateScreen />);
    await fireEvent.changeText(screen.getByLabelText('What’s it called?'), 'Swift Workshop');
    await fireEvent.changeText(screen.getByLabelText('Where?'), 'Seminar Hall 2');
    await fireEvent.press(screen.getByRole('button', { name: 'Date: Choose a day' }));
    expect(screen.getByRole('button', { name: 'Sun, 1 November 2026' })).toBeDisabled(); // past
    await fireEvent.press(screen.getByRole('button', { name: 'Thu, 5 November 2026' }));
    await pickHour('Starts', '5');
    await pickHour('Ends', '4'); // 5 pm to 4 pm is a mistake, not a 23-hour event
    expect(screen.getByRole('button', { name: 'Publish event' })).toBeDisabled();

    await pickHour('Ends', '7');
    await fireEvent.press(screen.getByRole('button', { name: 'Publish event' }));
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Swift Workshop',
        starts_at: '2026-11-05T11:30:00.000Z',
        ends_at: '2026-11-05T13:30:00.000Z',
      }),
      expect.anything()
    );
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
    expect(mockRegister).toHaveBeenCalledWith('evt-1', expect.anything());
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

describe('EditEventScreen', () => {
  it('warns hosts before saving that editing a published club event sends it back to the AD', async () => {
    mockClubId = 'c1';
    mockEventStatus = 'published';
    await render(<EditEventScreen />);
    expect(screen.getByText(/sends this club event back to your AD for approval/)).toBeTruthy();
  });

  it('does not show club AD warning for faculty events', async () => {
    mockClubId = null;
    mockEventStatus = 'published';
    await render(<EditEventScreen />);
    expect(screen.getByText(/everyone registered gets an alert/)).toBeTruthy();
    expect(screen.queryByText(/back to your AD for approval/)).toBeNull();
  });
});

describe('event questions', () => {
  const question = { id: 'q1', kind: 'short_text', label: 'T-shirt size?', help: 'S to XL', options: null, required: true };

  it('asks required questions and registers with the answers', async () => {
    mockQuestions = [question, { ...question, id: 'q2', label: 'Anything else?', help: null, required: false }];
    await render(<EventDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'I’m going' }));
    expect(screen.getByText('S to XL')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Complete registration' }));
    expect(screen.getByText('Please answer every required question to continue.')).toBeTruthy();
    expect(mockRegister).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('T-shirt size?'), ' M ');
    await fireEvent.press(screen.getByRole('button', { name: 'Complete registration' }));
    expect(mockRegister).toHaveBeenCalledWith({ eventId: 'evt-1', answers: { q1: 'M' } }, expect.anything());
  });

  it('shows the server error beside the questions', async () => {
    mockQuestions = [question];
    mockRegisterError = new Error('guests_not_allowed');
    await render(<EventDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'I’m going' }));
    expect(
      screen.getAllByText('This event is for verified Parul students. If you have a Parul email, link it in Profile.').length,
    ).toBeGreaterThan(0);
  });

  it('blocks registering and offers a retry when the questions fail to load', async () => {
    mockQuestions = undefined;
    await render(<EventDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'I’m going' }));
    expect(mockRegister).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(mockRefetchQuestions).toHaveBeenCalled();
  });

  it('lets a registered student answer a late question', async () => {
    mockRegistration = { id: 'reg-1', status: 'registered' };
    mockPending = [{ ...question, id: undefined, question_id: 'q9' }];
    await render(<EventDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Answer new questions' }));
    await fireEvent.changeText(screen.getByLabelText('T-shirt size?'), 'L');
    await fireEvent.press(screen.getByRole('button', { name: 'Submit answers' }));
    expect(mockAnswer).toHaveBeenCalledWith({ q9: 'L' }, expect.anything());
  });
});
