import { act, fireEvent, render, screen } from '@testing-library/react-native';

import EventScreen from '@/app/event/[id]/index';
import { OfficeLook } from '@/hooks/use-theme';
import { shareCsv } from '@/lib/csv';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
let mockView: string | undefined;
jest.mock('expo-router', () => ({
  router: { push: (href: unknown) => mockPush(href), navigate: (href: unknown) => mockNavigate(href), back: jest.fn() },
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'evt-1', view: mockView }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));


const mockQuery = (data: unknown, extra: object = {}) => ({
  data,
  error: null,
  isPending: false,
  fetchStatus: 'idle',
  refetch: jest.fn(),
  ...extra,
});

const event = {
  id: 'evt-1',
  title: 'Swift Workshop',
  status: 'published',
  description: 'Build an app.',
  venue: 'Seminar Hall 2',
  organizer_name: 'Prof Mehta',
  registered_count: 2,
  waiting_count: 1,
  seat_limit: 2,
  starts_at: '2026-01-02T04:30:00Z',
  ends_at: '2026-01-02T06:30:00Z',
  institute_id: 1,
  department_id: 2,
  remarks: null,
};

const person = (n: number, over: object = {}) => ({
  user_id: `u${n}`,
  full_name: `Student ${n}`,
  student_id: `25UG00${n}`,
  is_guest: false,
  college: null,
  institute: 'PIET',
  department: 'CSE',
  programme: 'B.Tech CSE',
  batch: '2025',
  semester: 2,
  phone: '9876543210',
  residence: 'hosteller',
  status: 'registered',
  registered_at: '2026-01-01T05:00:00Z',
  days_attended: [1],
  answers: { q1: '=HYPERLINK("x")', q2: ['A', 'B'] },
  total: 2,
  ...over,
});

let mockRuns = false;
let mockSees = false;
let mockReviews = false;
let mockScope = false;
let mockPeople: unknown = [];
let mockPeopleError: unknown = null;
const mockSearch = jest.fn();
const mockExport = jest.fn();
const mockRosterCall = jest.fn();
const mockRefetch = jest.fn();
const mockFreshQuestions = jest.fn();
const mockQuestions = [
  { id: 'q1', label: 'Laptop?', required: true, archived_at: null },
  { id: 'q2', label: 'Laptop?', required: false, archived_at: null },
];

jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/lib/api/tickets', () => ({
  useIsEventOrganizer: () => mockQuery(mockRuns),
  useCanCheckIn: () => mockQuery(false),
}));
jest.mock('@/lib/api/roles', () => ({
  useCanSeeRegistrations: () => mockQuery(mockSees),
  useCanReviewEvent: () => mockQuery(mockReviews),
  useIsScopeAdmin: () => mockQuery(mockScope),
}));
jest.mock('@/hooks/use-staff-menu', () => ({ useStaffMenu: () => ({ items: [{ key: 'approvals', href: '/manage' }] }) }));
jest.mock('@/lib/api/events', () => ({
  useEvent: () => mockQuery(event),
  useMyRegistration: () => mockQuery(null),
  useWaitingPosition: () => mockQuery(null),
  useIsCheckedIn: () => mockQuery(false),
  useRegister: () => ({}),
  useCancelRegistration: () => ({}),
  useEventRoster: () => {
    mockRosterCall();
    return mockQuery([{ full_name: 'Ravi Shah', student_id: '25UG009', parul_email: 'ravi@secret.test', checked_in_at: null }]);
  },
}));
jest.mock('@/lib/api/days', () => ({
  useEventDays: () => mockQuery([]),
  useEventDayCounts: () => mockQuery([{ day_id: 'd1', day_no: 1, checked_in: 1 }]),
}));
jest.mock('@/lib/api/questions', () => ({
  useEventQuestions: () => mockQuery(mockQuestions, { refetch: mockFreshQuestions }),
  useEventRegistrations: (_id: string, options: { search: string }) => {
    mockSearch(options);
    return mockQuery(mockPeopleError ? undefined : mockPeople, { error: mockPeopleError, refetch: mockRefetch });
  },
  useExportEventRegistrations: () => ({ mutateAsync: mockExport }),
}));
jest.mock('@/lib/csv', () => ({ ...jest.requireActual('@/lib/csv'), shareCsv: jest.fn() }));

jest.mock('@/lib/api/portal', () => ({ useStaffEvents: () => mockQuery([]) }));

// The student page has its own tests; here a stand-in shows that it was chosen.
jest.mock('@/components/stage-page', () => {
  const { Text } = jest.requireActual('react-native');
  return { StagePage: () => <Text>student page</Text>, StageTitle: () => null };
});
jest.mock('@/lib/api/profile', () => ({ useMyProfile: () => ({ data: undefined }), hasRegistrationDetails: () => false }));
jest.mock('@/lib/api/certificates', () => ({ useCompleteEvent: () => ({}) }));

const show = (office = true) =>
  render(
    <OfficeLook value={office}>
      <EventScreen />
    </OfficeLook>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockView = undefined;
  mockRuns = true;
  mockSees = true;
  mockReviews = false;
  mockScope = false;
  mockPeople = [person(1), person(2, { status: 'waiting', days_attended: [] })];
  mockPeopleError = null;
  mockExport.mockResolvedValue(mockPeople);
  mockFreshQuestions.mockResolvedValue({ data: mockQuestions, isError: false });
});

test('the runner sees the event, the list, details and the download', async () => {
  await show();
  expect(screen.getByRole('header', { name: 'Swift Workshop' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Change this event' })).toBeTruthy();
  expect(screen.getByText('Student 1')).toBeTruthy();
  expect(screen.getByText('Waiting list')).toBeTruthy();
  expect(screen.getByText('Day 1: 1 arrived')).toBeTruthy();
  expect(screen.queryByText('9876543210')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Details of Student 1' }));
  expect(screen.getByText('9876543210')).toBeTruthy();
  expect(screen.getByText('A; B')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Check-in, helpers and finish' }));
  expect(mockPush).toHaveBeenCalledWith('/event/evt-1?view=student');
  expect(mockExport).not.toHaveBeenCalled();
});

test('the questions section lists each one with required or optional', async () => {
  await show();
  await fireEvent.press(screen.getByRole('radio', { name: 'Questions' }));
  expect(screen.getAllByText('Laptop?')).toHaveLength(2);
  expect(screen.getByText('Required')).toBeTruthy();
  expect(screen.getByText('Optional')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Change questions' })).toBeTruthy();
});

test('a scope admin who does not run it gets the full list and no change button', async () => {
  mockRuns = false;
  mockScope = true;
  await show();
  expect(screen.getByRole('button', { name: 'Download list for Excel' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Change this event' })).toBeNull();
  expect(screen.getByRole('button', { name: 'See the student page' })).toBeTruthy();
});

test('both change buttons open the edit page of this event', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Change this event' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/event/evt-1/edit');
  mockNavigate.mockClear();
  await fireEvent.press(screen.getByRole('radio', { name: 'Questions' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Change questions' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/event/evt-1/edit');
});

test('the file uses the questions as they are now, and India time', async () => {
  mockFreshQuestions.mockResolvedValue({
    data: [...mockQuestions, { id: 'q3', label: 'Added later', required: false, archived_at: null }],
    isError: false,
  });
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Download list for Excel' }));
  const csv = (shareCsv as jest.Mock).mock.calls[0][1] as string;
  expect(csv).toContain('"Question: Added later"');
  expect(csv).toContain('"2026-01-01 10:30"');
});

test('questions that cannot be fetched again mean no file', async () => {
  mockFreshQuestions.mockResolvedValue({ data: mockQuestions, isError: true, error: new Error('network') });
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Download list for Excel' }));
  expect(screen.getByText('The list did not download. Try again.')).toBeTruthy();
  expect(shareCsv).not.toHaveBeenCalled();
});

test('details name a removed question without a number', async () => {
  mockPeople = [person(1, { answers: { gone: 'Blue' } })];
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Details of Student 1' }));
  expect(screen.getByText('Removed question')).toBeTruthy();
  expect(screen.getByText('Blue')).toBeTruthy();
});

test('a coordinator gets names and arrivals only, and the full list is never asked for', async () => {
  mockRuns = false;
  await show();
  expect(screen.getByText('Ravi Shah')).toBeTruthy();
  expect(screen.queryByText('ravi@secret.test')).toBeNull();
  expect(screen.queryByRole('button', { name: /^Details/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Download list for Excel' })).toBeNull();
  expect(mockSearch).not.toHaveBeenCalled();
  expect(mockExport).not.toHaveBeenCalled();
});

test('a reviewer who cannot see registrations gets no list', async () => {
  mockRuns = false;
  mockSees = false;
  mockReviews = true;
  await show();
  expect(screen.getByRole('header', { name: 'Swift Workshop' })).toBeTruthy();
  expect(screen.queryByRole('radio', { name: 'People' })).toBeNull();
  expect(mockSearch).not.toHaveBeenCalled();
  expect(mockRosterCall).not.toHaveBeenCalled();
});

test('someone with no part in the event gets the student page', async () => {
  mockRuns = false;
  mockSees = false;
  await show();
  expect(screen.getByText('student page')).toBeTruthy();
  expect(mockSearch).not.toHaveBeenCalled();
});

test('a phone and ?view=student get the student page', async () => {
  const phone = await show(false);
  expect(screen.getByText('student page')).toBeTruthy();
  await phone.unmount();
  mockView = 'student';
  await show();
  expect(screen.getByText('student page')).toBeTruthy();
  expect(mockSearch).not.toHaveBeenCalled();
});

test('the export runs only on a press, once, with a column for each question', async () => {
  let done: (rows: unknown) => void = () => {};
  mockExport.mockReturnValue(new Promise((resolve) => (done = resolve)));
  await show();
  const button = screen.getByRole('button', { name: 'Download list for Excel' });
  await fireEvent.press(button);
  await fireEvent.press(button);
  expect(mockExport).toHaveBeenCalledTimes(1);
  await act(async () => done(mockPeople));
  const csv = (shareCsv as jest.Mock).mock.calls[0][1] as string;
  expect(csv).toContain('"Question: Laptop?","Question: Laptop? (2)"');
  expect(csv).toContain(`"'=HYPERLINK(""x"")","A; B"`);
});

test('a failed export says so', async () => {
  mockExport.mockRejectedValue(new Error('boom'));
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Download list for Excel' }));
  expect(screen.getByText('The list did not download. Try again.')).toBeTruthy();
  expect(shareCsv).not.toHaveBeenCalled();
});

test('a list that fails to load offers another try; a refusal does not', async () => {
  mockPeopleError = new Error('network');
  const page = await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(mockRefetch).toHaveBeenCalled();
  await page.unmount();
  mockPeopleError = { code: '42501', message: 'permission denied' };
  await show();
  expect(screen.getByText(/You cannot see this list/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

test('search waits, then asks the server', async () => {
  jest.useFakeTimers();
  try {
    await show();
    mockPeople = [];
    await fireEvent.changeText(screen.getByLabelText('Search by name or enrolment number'), ' zed ');
    expect(mockSearch).not.toHaveBeenCalledWith(expect.objectContaining({ search: 'zed' }));
    await act(async () => jest.advanceTimersByTime(300));
    expect(mockSearch).toHaveBeenLastCalledWith({ search: 'zed', limit: 50, offset: 0 });
    expect(screen.getByText('Nobody on this list has that name or number.')).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

test('show more asks for the next page', async () => {
  mockPeople = [person(1, { total: 80 })];
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Show more people' }));
  expect(mockSearch).toHaveBeenCalledWith({ search: '', limit: 50, offset: 50 });
});
