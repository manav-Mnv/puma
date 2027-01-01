import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';

import EventScreen from '@/app/event/[id]/index';
import { OfficeLook } from '@/hooks/use-theme';

jest.mock('@/components/team-consent', () => ({ TeamConsent: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'evt-1' }),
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

const hour = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * hour).toISOString();
const base = {
  id: 'evt-1',
  title: 'Swift Workshop',
  status: 'published',
  organizer_name: 'Prof Mehta',
  registered_count: 3,
  waiting_count: 0,
  seat_limit: null,
  institute_id: 1,
  department_id: 2,
  cert_min_days: 1,
  starts_at: at(-30),
  ends_at: at(1),
};
const person = (n: number, over: object = {}) => ({
  user_id: `u${n}`,
  full_name: `Student ${n}`,
  student_id: `25UG${n}`,
  days_attended: 2,
  days_total: 2,
  qualifies: true,
  decision: null as string | null,
  reason: null as string | null,
  serial: null as string | null,
  ...over,
});

let mockEvent = base;
let mockRuns = true;
let mockScope = false;
let mockRows: unknown[] | undefined = [];
let mockList: object = {};
let mockDays: unknown[] = [];
const mockRule = jest.fn();
const mockDecide = jest.fn();
const mockComplete = jest.fn();
const mockRetry = jest.fn();

jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/lib/api/tickets', () => ({
  useIsEventOrganizer: () => mockQuery(mockRuns),
  useCanCheckIn: () => mockQuery(false),
}));
jest.mock('@/lib/api/roles', () => ({
  useCanSeeRegistrations: () => mockQuery(true),
  useCanReviewEvent: () => mockQuery(false),
  useIsScopeAdmin: () => mockQuery(mockScope),
}));
jest.mock('@/hooks/use-staff-menu', () => ({ useStaffMenu: () => ({ items: [] }) }));
jest.mock('@/lib/api/events', () => ({ useEvent: () => mockQuery(mockEvent), useEventRoster: () => mockQuery([]) }));
jest.mock('@/lib/api/days', () => ({
  useEventDays: () => mockQuery(mockDays),
  useEventDayCounts: () => mockQuery([]),
  useCertificateList: () => mockQuery(mockRows, { refetch: mockRetry, ...mockList }),
  useSetCertificateRule: () => ({ mutateAsync: mockRule }),
  useSetCertificateDecision: () => ({ mutateAsync: mockDecide }),
}));
jest.mock('@/lib/api/questions', () => ({
  useEventQuestions: () => mockQuery([]),
  useEventRegistrations: () => mockQuery([]),
  useExportEventRegistrations: () => ({}),
}));
jest.mock('@/components/stage-page', () => ({ StagePage: () => null, StageTitle: () => null }));
jest.mock('@/lib/api/certificates', () => ({ useCompleteEvent: () => ({ mutateAsync: mockComplete }) }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

const FINISH = 'Finish the event and give certificates';
const button = (name: string | RegExp) => screen.queryByRole('button', { name });
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

async function open() {
  await render(
    <OfficeLook value>
      <EventScreen />
    </OfficeLook>,
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Certificates' }));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockEvent = base;
  mockRuns = true;
  mockScope = false;
  mockList = {};
  mockDays = [
    { day_no: 1, starts_at: at(-30), ends_at: at(-28) },
    { day_no: 2, starts_at: at(-1), ends_at: at(1) },
  ];
  mockRows = [
    person(1),
    person(2, { qualifies: false, days_attended: 1 }),
    person(3, { decision: 'withhold', reason: 'Left early' }),
  ];
  mockRule.mockResolvedValue(null);
  mockDecide.mockResolvedValue(null);
  mockComplete.mockResolvedValue({ issued: 1, total: 1 });
  mockRetry.mockResolvedValue({ error: null });
});

test('the finish question reads the list again first, and stays closed when that fails', async () => {
  await open();
  mockRetry.mockResolvedValueOnce({ error: new Error('not_event_organizer') });
  await press(FINISH);
  expect(button('Yes, finish the event')).toBeNull();
  expect(screen.getByText(/You can no longer change this event/)).toBeTruthy();
  mockRetry.mockImplementationOnce(async () => {
    mockRows = [person(1), person(4)];
    return { error: null };
  });
  await press(FINISH);
  // The real list redraws the page by itself when new rows arrive.
  await screen.rerender(
    <OfficeLook value>
      <EventScreen />
    </OfficeLook>,
  );
  expect(screen.getByText(/2 people get a certificate now/)).toBeTruthy();
});

test('lists who came with their days and result, and filters those without', async () => {
  await open();
  expect(screen.getByText('1 person gets a certificate')).toBeTruthy();
  expect(screen.getByText('Too few days')).toBeTruthy();
  expect(screen.getByText('Came 1 of 2 days')).toBeTruthy();
  expect(screen.getByText('Left early')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Without a certificate' }));
  expect(screen.queryByText('Student 1')).toBeNull();
  expect(screen.getByText('Student 2')).toBeTruthy();
});

test('an organiser changes the days needed', async () => {
  await open();
  await fireEvent.press(screen.getByRole('radio', { name: '2 days' }));
  expect(mockRule).toHaveBeenCalledWith(2);
  expect(screen.getByText('The rule is saved.')).toBeTruthy();
});

test('an area admin who does not run the event only looks', async () => {
  mockRuns = false;
  mockScope = true;
  await open();
  expect(screen.getByText('Everyone who came 1 of 2 days')).toBeTruthy();
  expect(screen.queryByRole('radio', { name: '2 days' })).toBeNull();
  expect(button(/^(Give|Hold|Undo|Finish)/)).toBeNull();
});

test('someone who neither runs it nor is area admin has no Certificates part', async () => {
  mockRuns = false;
  await render(
    <OfficeLook value>
      <EventScreen />
    </OfficeLook>,
  );
  expect(screen.queryByRole('radio', { name: 'Certificates' })).toBeNull();
});

test('give anyway and hold back need a reason; undo sends no reason', async () => {
  await open();
  await press('Give Student 2 a certificate anyway?');
  await press('Yes, give it');
  expect(mockDecide).not.toHaveBeenCalled();
  expect(screen.getByText(/at least 3 characters/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Reason'), ' Ran the stall ');
  await press('Yes, give it');
  expect(mockDecide).toHaveBeenLastCalledWith({ userId: 'u2', decision: 'give', reason: 'Ran the stall' });
  await press('Hold back the certificate of Student 1?');
  await fireEvent.changeText(screen.getByLabelText('Reason'), 'Left at noon');
  await press('Yes, hold it back');
  expect(mockDecide).toHaveBeenLastCalledWith({ userId: 'u1', decision: 'withhold', reason: 'Left at noon' });
  await press('Undo the choice for Student 3');
  expect(mockDecide).toHaveBeenLastCalledWith({ userId: 'u3', decision: 'clear', reason: undefined });
});

test('finishing asks first, warns that the event has not ended, and is sent once', async () => {
  let done: (result: unknown) => void = () => {};
  mockComplete.mockReturnValue(new Promise((resolve) => (done = resolve)));
  await open();
  await press(FINISH);
  expect(mockComplete).not.toHaveBeenCalled();
  expect(screen.getByText(/The event has not ended yet\. 1 person gets .* cannot be undone\./)).toBeTruthy();
  const yes = screen.getByRole('button', { name: 'Yes, finish the event' });
  await fireEvent.press(yes);
  await fireEvent.press(yes);
  expect(mockComplete).toHaveBeenCalledTimes(1);
  await act(async () => done({ issued: 1, total: 1 }));
  expect(screen.getByText('Event completed. 1 certificate issued.')).toBeTruthy();
});

test('cancel does not finish, and a refusal is shown', async () => {
  mockComplete.mockRejectedValue(new Error('event_not_started'));
  await open();
  await press(FINISH);
  await press('Cancel');
  expect(mockComplete).not.toHaveBeenCalled();
  await press(FINISH);
  await press('Yes, finish the event');
  expect(screen.getByText('You can complete an event once it has started.')).toBeTruthy();
});

test('before the last day starts there is no finish button', async () => {
  mockDays = [
    { day_no: 1, starts_at: at(-1), ends_at: at(1) },
    { day_no: 2, starts_at: at(24), ends_at: at(26) },
  ];
  await open();
  expect(button(FINISH)).toBeNull();
  expect(screen.getByText(/once the last day starts/)).toBeTruthy();
});

test('a finished event counts what was given, keeps those fixed, and asks before a late one', async () => {
  mockEvent = { ...base, status: 'completed' };
  mockRows = [
    person(1, { serial: 'EDGE-1' }),
    person(2, { qualifies: false }),
    person(3, { decision: 'withhold', reason: 'Left early' }),
  ];
  await open();
  expect(screen.getByText('1 certificate given')).toBeTruthy();
  expect(screen.getByText('Certificate given')).toBeTruthy();
  expect(button(FINISH)).toBeNull();
  expect(button(/Student 1/)).toBeNull();
  expect(screen.queryByRole('radio', { name: '2 days' })).toBeNull();
  await press('Undo the choice for Student 3');
  expect(mockDecide).not.toHaveBeenCalled();
  await press('Yes, give it');
  expect(mockDecide).toHaveBeenCalledWith({ userId: 'u3', decision: 'clear', reason: undefined });
});

test('nobody checked in: the event can still be finished', async () => {
  mockRows = [];
  await open();
  expect(screen.getByText('Nobody has checked in')).toBeTruthy();
  await press(FINISH);
  expect(screen.getByText(/Nobody gets a certificate now/)).toBeTruthy();
});

test('more than 1,000 people: twelve first, then more, all counted', async () => {
  mockRows = Array.from({ length: 1001 }, (_, i) => person(i));
  await open();
  expect(screen.getByText('1001 people get a certificate')).toBeTruthy();
  expect(screen.queryByText('Student 12')).toBeNull();
  await press('Show more');
  expect(screen.getByText('Student 12')).toBeTruthy();
});

test.each([
  ['loading', {}, null],
  ['offline', { fetchStatus: 'paused' }, 'You are offline. Connect to the internet and try again.'],
  ['failed', { error: new Error('boom') }, 'Something went wrong. Please try again.'],
])('the list while %s', async (_name, extra, words) => {
  mockRows = undefined;
  mockList = extra;
  await open();
  expect(screen.queryByText('Who gets a certificate?')).toBeNull();
  if (!words) return expect(button('Try again')).toBeNull();
  await press('Try again');
  expect(mockRetry).toHaveBeenCalled();
});

test('the whole list is read in pages of 1,000', async () => {
  const { QueryClient, QueryClientProvider } = jest.requireActual('@tanstack/react-query');
  const { supabase } = jest.requireMock('@/lib/supabase');
  const rows = Array.from({ length: 1001 }, (_, i) => person(i));
  const range = jest.fn((from: number, to: number) => Promise.resolve({ data: rows.slice(from, to + 1), error: null }));
  supabase.rpc.mockReturnValue({ range });
  const { useCertificateList } = jest.requireActual('@/lib/api/days');
  const client = new QueryClient();
  const { unmount } = await renderHook(() => useCertificateList('evt-1'), {
    wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await waitFor(() => expect(client.getQueryData(['certificate-list', 'evt-1', 'me'])).toHaveLength(1001));
  expect(range.mock.calls).toEqual([[0, 999], [1000, 1999]]);
  await unmount();
  client.clear();
});
