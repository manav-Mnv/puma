import { act, fireEvent, render, screen } from '@testing-library/react-native';

import EventScreen from '@/app/event/[id]/index';
import { OfficeLook } from '@/hooks/use-theme';

const mockPush = jest.fn();
jest.mock('@/components/team-consent', () => ({ TeamConsent: () => null }));
jest.mock('expo-router', () => ({
  router: { push: (href: unknown) => mockPush(href), navigate: jest.fn(), back: jest.fn() },
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'evt-1' }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: false }, jest.fn()],
}));

const mockQuery = (data: unknown, extra: object = {}) => ({
  data,
  error: null,
  isPending: false,
  fetchStatus: 'idle',
  refetch: jest.fn(),
  ...extra,
});

const hour = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * hour).toISOString();
const base = {
  id: 'evt-1',
  title: 'Swift Workshop',
  status: 'published',
  organizer_name: 'Prof Mehta',
  registered_count: 2,
  waiting_count: 0,
  seat_limit: null,
  institute_id: 1,
  department_id: 2,
  starts_at: at(-1),
  ends_at: at(1),
};

let mockEvent = base;
let mockRuns = true;
let mockMay = true;
let mockCountError: Error | null = null;
let mockPaused = false;
let mockDays: unknown[] = [];
const mockCheckIn = jest.fn();
const mockRetry = jest.fn();

jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/lib/api/tickets', () => ({
  useIsEventOrganizer: () => mockQuery(mockRuns),
  useCanCheckIn: () => mockQuery(mockMay),
  useCheckedInCount: () => mockQuery(mockCountError ? undefined : 7, { error: mockCountError, refetch: mockRetry }),
  useCheckIn: () => ({ mutate: mockCheckIn, isPending: false, isPaused: mockPaused }),
}));
jest.mock('@/lib/api/roles', () => ({
  useCanSeeRegistrations: () => mockQuery(true),
  useCanReviewEvent: () => mockQuery(false),
  useIsScopeAdmin: () => mockQuery(false),
}));
jest.mock('@/hooks/use-staff-menu', () => ({ useStaffMenu: () => ({ items: [] }) }));
jest.mock('@/lib/api/events', () => ({ useEvent: () => mockQuery(mockEvent), useEventRoster: () => mockQuery([]) }));
jest.mock('@/lib/api/days', () => ({
  useEventDays: () => mockQuery(mockDays),
  useEventDayCounts: () => mockQuery(mockCountError ? undefined : [{ day_id: 1, day_no: 1, checked_in: 3 }], { error: mockCountError, refetch: mockRetry }),
}));
jest.mock('@/lib/api/questions', () => ({
  useEventQuestions: () => mockQuery([]),
  useEventRegistrations: () => mockQuery([]),
  useExportEventRegistrations: () => ({}),
}));
jest.mock('@/components/stage-page', () => ({ StagePage: () => null, StageTitle: () => null }));
jest.mock('@/lib/api/certificates', () => ({ useCompleteEvent: () => ({}) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const CODE = 'Or type the ticket code';
const button = (name: string) => screen.queryByRole('button', { name });
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

async function openDoor() {
  await render(
    <OfficeLook value>
      <EventScreen />
    </OfficeLook>,
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Check-in' }));
}

async function typeCode(code: string) {
  await fireEvent.changeText(screen.getByLabelText(CODE), code);
  await press('Check in');
}

const answers = (result: object) =>
  mockCheckIn.mockImplementation((_code, { onSuccess }) =>
    onSuccess({ full_name: 'Ravi Shah', student_id: '25UG030303', verification_status: 'verified', ...result }),
  );
const refuses = (code: string) => mockCheckIn.mockImplementation((_code, { onError }) => onError(new Error(code)));

beforeEach(() => {
  jest.clearAllMocks();
  mockCheckIn.mockReset();
  mockEvent = base;
  mockRuns = true;
  mockMay = true;
  mockCountError = null;
  mockPaused = false;
  mockDays = [];
});

test('someone who may not check in has no Check-in part', async () => {
  mockMay = false;
  await render(
    <OfficeLook value>
      <EventScreen />
    </OfficeLook>,
  );
  expect(screen.queryByRole('radio', { name: 'Check-in' })).toBeNull();
});

test('shows today and the arrived count, and the big-screen link for organisers only', async () => {
  await openDoor();
  expect(screen.getByText('3 arrived')).toBeTruthy();
  await press('Show the code on a big screen');
  expect(mockPush).toHaveBeenCalledWith('/event/evt-1/display');
});

test('a helper who does not run the event gets no big-screen link', async () => {
  mockRuns = false;
  await openDoor();
  expect(screen.getByLabelText(CODE)).toBeTruthy();
  expect(button('Show the code on a big screen')).toBeNull();
});

test('the camera opens only when asked', async () => {
  await openDoor();
  expect(button('Allow camera')).toBeNull();
  await press('Open the camera');
  expect(button('Allow camera')).toBeTruthy();
});

test('a check-in shows the name, never the number, and is sent once', async () => {
  let done: (result: unknown) => void = () => {};
  mockCheckIn.mockImplementation((_code, { onSuccess }) => (done = onSuccess));
  await openDoor();
  await typeCode('abc123');
  await press('Check in');
  await fireEvent(screen.getByLabelText(CODE), 'submitEditing');
  expect(mockCheckIn).toHaveBeenCalledTimes(1);
  await act(async () => done({ status: 'ok', full_name: 'Ravi Shah', student_id: '25UG030303' }));
  expect(screen.getByText('Ravi Shah')).toBeTruthy();
  expect(screen.getByText('Checked in')).toBeTruthy();
  expect(screen.queryByText('25UG030303')).toBeNull();
  await press('Next person');
  expect(screen.getByLabelText(CODE).props.value).toBe('');
});

test('already checked in says so', async () => {
  answers({ status: 'already' });
  await openDoor();
  await typeCode('abc123');
  expect(screen.getByText('Already checked in today')).toBeTruthy();
});

test.each(['wrong_event', 'ticket_not_found'])('%s is a wrong pass', async (code) => {
  refuses(code);
  await openDoor();
  await typeCode('abc123');
  expect(screen.getByText('This pass is not for this event')).toBeTruthy();
});

test('another server error is shown in its own words', async () => {
  refuses('on_waiting_list');
  await openDoor();
  await typeCode('abc123');
  expect(screen.getByText('Not checked in')).toBeTruthy();
  expect(screen.getByText(/waiting list and doesn’t have a seat/)).toBeTruthy();
});

test('a helper who was removed loses the scanner', async () => {
  refuses('not_event_organizer');
  await openDoor();
  await typeCode('abc123');
  expect(screen.getByText('You no longer have scanner access for this event.')).toBeTruthy();
  expect(screen.queryByLabelText(CODE)).toBeNull();
});

test('before check-in opens it says when, and the server still decides', async () => {
  mockEvent = { ...base, starts_at: at(48), ends_at: at(50) };
  await openDoor();
  expect(screen.getByText(/^Check-in opens 2 hours before the start:/)).toBeTruthy();
  expect(screen.getByLabelText(CODE)).toBeTruthy();
});

test('after the last day it says check-in has closed', async () => {
  mockEvent = { ...base, starts_at: at(-10), ends_at: at(-8) };
  await openDoor();
  expect(screen.getByText('Check-in has closed for this event.')).toBeTruthy();
});

test('on a later day of a long event it names the day', async () => {
  mockDays = [
    { day_no: 1, starts_at: at(-25), ends_at: at(-23) },
    { day_no: 2, starts_at: at(-1), ends_at: at(1) },
  ];
  await openDoor();
  expect(screen.getByText(/^Day 2 of 2,/)).toBeTruthy();
});

test('when two days touch, it names the day that is running', async () => {
  mockDays = [
    { day_no: 1, starts_at: at(-4), ends_at: at(-0.5) },
    { day_no: 2, starts_at: at(-0.5), ends_at: at(3) },
  ];
  await openDoor();
  expect(screen.getByText(/^Day 2 of 2,/)).toBeTruthy();
});

test('a finished event has no scanner', async () => {
  mockEvent = { ...base, status: 'completed' };
  await openDoor();
  expect(screen.getByText('This event is over. Scanning is closed.')).toBeTruthy();
  expect(screen.queryByLabelText(CODE)).toBeNull();
});

test('a failed count offers to try again, and an offline scan says so', async () => {
  mockCountError = new Error('boom');
  mockPaused = true;
  await openDoor();
  expect(screen.getByText('You are offline. Connect to the internet and try again.')).toBeTruthy();
  await press('Try again');
  expect(mockRetry).toHaveBeenCalled();
});
