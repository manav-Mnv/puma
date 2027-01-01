import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import EventScreen from '@/app/event/[id]/index';
import { OfficeLook } from '@/hooks/use-theme';
import { shareCsv } from '@/lib/csv';
import { askGoogle, createSheet, openInNewTab, SheetError } from '@/lib/google-sheets';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
let mockView: string | undefined;
jest.mock('@/components/team-consent', () => ({ TeamConsent: () => null }));
jest.mock('@/components/event-page-editor', () => ({ EventPageEditor: () => null }));
jest.mock('@/components/event-page-content', () => ({ EventPageContent: () => null }));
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

jest.mock('@/lib/google-sheets', () => ({
  ...jest.requireActual('@/lib/google-sheets'),
  loadGoogle: jest.fn(() => Promise.resolve()),
  askGoogle: jest.fn(),
  createSheet: jest.fn(),
  openInNewTab: jest.fn(),
}));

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
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel the event and more' }));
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

describe('Open in Google Sheets', () => {
  const url = 'https://docs.google.com/spreadsheets/d/1';
  const rows = () => (createSheet as jest.Mock).mock.calls[0][2] as Record<string, unknown>[];
  const press = () => fireEvent.press(screen.getByRole('button', { name: 'Open in Google Sheets' }));

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
    (askGoogle as jest.Mock).mockResolvedValue('token-1');
    (createSheet as jest.Mock).mockResolvedValue(url);
    (openInNewTab as jest.Mock).mockReturnValue(true);
  });
  afterEach(() => jest.restoreAllMocks());

  test('one press logs the export, makes the sheet and opens it, without phone numbers', async () => {
    await show();
    expect(createSheet).not.toHaveBeenCalled();
    await press();
    expect(mockExport).toHaveBeenCalledTimes(1);
    expect((createSheet as jest.Mock).mock.calls[0].slice(0, 2)).toEqual(['token-1', expect.stringContaining('Swift Workshop')]);
    expect(rows()).toHaveLength(2);
    expect(rows()[0]).not.toHaveProperty('Phone');
    expect(rows()[0]['Question: Laptop?']).toBe('=HYPERLINK("x")');
    expect(openInNewTab).toHaveBeenCalledWith(url);
    expect(screen.getByText('The new sheet is in your Google Drive.')).toBeTruthy();
    // For a browser that blocked the tab.
    await fireEvent.press(screen.getByRole('button', { name: 'Open the sheet' }));
    expect(openInNewTab).toHaveBeenCalledTimes(2);
    expect(shareCsv).not.toHaveBeenCalled();
  });

  test('a blocked tab is said, and the button still opens the sheet', async () => {
    (openInNewTab as jest.Mock).mockReturnValue(false);
    await show();
    await press();
    expect(screen.getByText(/Your browser blocked the new tab/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Open the sheet' }));
    expect(openInNewTab).toHaveBeenLastCalledWith(url);
  });

  test('the phone tick cannot move while the sheet is being made', async () => {
    let allow: (token: string) => void = () => {};
    (askGoogle as jest.Mock).mockReturnValue(new Promise((resolve) => (allow = resolve)));
    await show();
    const tick = () => screen.getByRole('checkbox', { name: 'Include phone numbers in the Google Sheet' });
    await fireEvent.press(tick());
    await press();
    await fireEvent.press(tick());
    expect(tick().props.accessibilityState).toMatchObject({ checked: true });
    await act(async () => allow('token-1'));
    expect(rows()[0].Phone).toBe('9876543210');
  });

  test('the sheet has its own column order, earliest registration first; the file keeps its order', async () => {
    const people = [person(1, { registered_at: '2026-01-01T09:00:00Z' }), person(2)];
    mockExport.mockResolvedValue(people);
    await show();
    await press();
    expect(Object.keys(rows()[0]).slice(0, 13)).toEqual([
      'Registered on', 'Status', 'Name', 'Enrolment number', 'Semester', 'Programme', 'Department', 'Batch',
      'Institute', 'Days attended', 'Lives in', 'Guest', 'Guest college',
    ]);
    expect(rows().map((r) => r.Name)).toEqual(['Student 2', 'Student 1']);
    await fireEvent.press(screen.getByRole('button', { name: 'Download list for Excel' }));
    const csv = (shareCsv as jest.Mock).mock.calls[0][1] as string;
    expect(csv.startsWith('"Name","Enrolment number"')).toBe(true);
    expect(csv.indexOf('Student 1')).toBeLessThan(csv.indexOf('Student 2'));
  });

  test('phone numbers go in only when ticked, and the Excel file keeps them', async () => {
    await show();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Include phone numbers in the Google Sheet' }));
    await press();
    expect(rows()[0].Phone).toBe('9876543210');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Include phone numbers in the Google Sheet' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Download list for Excel' }));
    expect((shareCsv as jest.Mock).mock.calls[0][1]).toContain('"9876543210"');
  });

  test.each([
    ['popup_blocked', 'Your browser blocked the Google window.'],
    ['popup_closed', 'The Google window closed before you gave permission'],
    ['denied', 'Google did not give permission'],
    ['unreachable', 'Google could not be reached.'],
  ] as const)('%s is explained, and nothing is exported', async (problem, words) => {
    (askGoogle as jest.Mock).mockRejectedValue(new SheetError(problem));
    await show();
    await press();
    expect(screen.getByText(new RegExp(words))).toBeTruthy();
    expect(mockExport).not.toHaveBeenCalled();
    expect(createSheet).not.toHaveBeenCalled();
  });

  test('someone the database refuses gets no sheet', async () => {
    mockExport.mockRejectedValue({ code: '42501', message: 'permission denied' });
    await show();
    await press();
    expect(screen.getByText(/You cannot see this list/)).toBeTruthy();
    expect(createSheet).not.toHaveBeenCalled();
  });

  test('a failed request to Google says so', async () => {
    (createSheet as jest.Mock).mockRejectedValue(new TypeError('Failed to fetch'));
    await show();
    await press();
    expect(screen.getByText('The sheet was not made. Try again.')).toBeTruthy();
    expect(openInNewTab).not.toHaveBeenCalled();
  });

  test('the phone app has no button', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await show();
    expect(screen.getByRole('button', { name: 'Download list for Excel' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open in Google Sheets' })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
