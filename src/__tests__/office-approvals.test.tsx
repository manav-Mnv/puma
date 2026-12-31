import { act, fireEvent, render, screen } from '@testing-library/react-native';

import AdScreen from '@/app/ad';
import ManageScreen from '@/app/manage/index';
import { OfficeLook } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

let mockParams: { request?: string } = {};
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Link: ({ children }: { children: React.ReactNode }) => children,
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));

const mockQuery = (data: unknown, extra: object = {}) => ({
  data,
  error: null,
  isPending: false,
  refetch: jest.fn(),
  ...extra,
});

const eventRequest = {
  kind: 'event',
  id: 'evt-1',
  title: 'Swift Workshop',
  detail: '',
  requester_name: 'Asha Patel',
  created_at: '2027-01-01T04:30:00Z',
  overdue: false,
  department: 'CSE',
};

const clubRequest = {
  ...eventRequest,
  kind: 'club',
  id: 'club-1',
  title: 'Robotics Club',
  detail: 'We build robots.',
  overdue: true,
};

const reviewEvent = {
  id: 'evt-1',
  title: 'Swift Workshop',
  description: 'Learn Swift in one morning.',
  organizer_name: 'Prof Mehta',
  venue: 'Lab 2',
  seat_limit: 40,
  starts_at: '2027-01-02T04:30:00Z',
  ends_at: '2027-01-02T06:30:00Z',
  days: [],
  questions: [
    { label: 'Laptop model', required: true },
    { label: 'Diet', required: false },
  ],
};

const olderRequest = { ...eventRequest, id: 'evt-0', title: 'Old Draft' };
const mockOlderEvent = { ...reviewEvent, id: 'evt-0', description: 'Written long ago.' };

let mockAccess: object = {};
let mockRequests: unknown[] = [];
let mockEventQuery: object = {};
const mockQueueEnabled = jest.fn();
const mockDecide = jest.fn();
const mockReview = jest.fn();

jest.mock('@/lib/api/portal', () => ({
  usePortalAccess: () => mockAccess,
  useReviewQueue: (enabled: boolean) => {
    mockQueueEnabled(enabled);
    return mockQuery(enabled ? mockRequests : undefined);
  },
  useDecide: () => ({ mutateAsync: mockDecide }),
}));
jest.mock('@/lib/api/events', () => ({
  useReviewEvent: (id: string, enabled: boolean) => {
    mockReview(id, enabled);
    return id === 'evt-0' ? mockQuery(mockOlderEvent) : mockEventQuery;
  },
}));

// The pages for phones share these addresses and read departments.
jest.mock('@/lib/api/admin', () => ({ useDepartments: jest.fn() }));

const t = strings.office.approvals;
const open = (Screen = ManageScreen) =>
  render(
    <OfficeLook value>
      <Screen />
    </OfficeLook>,
  );
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => {
  mockAccess = { role: 'admin', isReviewer: true, needsDepartment: false, scopeError: null };
  mockRequests = [eventRequest, clubRequest];
  mockEventQuery = mockQuery(reviewEvent);
  mockQueueEnabled.mockClear();
  mockReview.mockClear();
  mockRedirect.mockClear();
  mockParams = {};
  mockDecide.mockReset().mockResolvedValue(undefined);
});

it('refuses somebody who does not approve requests', async () => {
  mockAccess = { role: 'student', isReviewer: false, needsDepartment: false, scopeError: null };
  await open(AdScreen);
  expect(screen.getByText(strings.office.states.blocked)).toBeTruthy();
  expect(screen.queryByText('Swift Workshop')).toBeNull();
});

it('lists what waits and reads the first one', async () => {
  await open();
  expect(screen.getByText('Robotics Club')).toBeTruthy();
  expect(screen.getByText(t.overdue)).toBeTruthy();
  expect(screen.getByText('Learn Swift in one morning.')).toBeTruthy();
  expect(screen.getByText('Asha Patel')).toBeTruthy();
  expect(screen.getByText('Laptop model\nDiet (optional)')).toBeTruthy();
  expect(mockReview).toHaveBeenLastCalledWith('evt-1', true);
});

it('asks before approving, then says it is done', async () => {
  await open(AdScreen);
  await press(t.approve);
  expect(mockDecide).not.toHaveBeenCalled();
  await press(t.yes);
  expect(mockDecide).toHaveBeenCalledWith({ kind: 'event', id: 'evt-1', approve: true, remarks: '' });
  expect(screen.getByText(t.approved('Swift Workshop'))).toBeTruthy();
});

it('does not send a request back without a note', async () => {
  await open();
  await press(t.back);
  await press(t.backSend);
  expect(mockDecide).not.toHaveBeenCalled();
  expect(screen.getByText(t.needNote)).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText(t.backTitle), '  Add the venue  ');
  await press(t.backSend);
  expect(mockDecide).toHaveBeenCalledWith({ kind: 'event', id: 'evt-1', approve: false, remarks: 'Add the venue' });
  expect(screen.getByText(t.returned('Swift Workshop'))).toBeTruthy();
});

it('shows why the database refused', async () => {
  mockDecide.mockRejectedValue(new Error('request_not_pending'));
  await open();
  await press(t.approve);
  await press(t.yes);
  expect(screen.getByText(strings.errors.request_not_pending)).toBeTruthy();
});

it('offers no answer until the event could be read', async () => {
  mockEventQuery = mockQuery(undefined, { isPending: true });
  await open();
  expect(screen.queryByRole('button', { name: t.approve })).toBeNull();
  expect(screen.queryByRole('button', { name: t.back })).toBeNull();
});

it('reads a club request and starts its note empty', async () => {
  await open();
  await press(t.back);
  await fireEvent.changeText(screen.getByLabelText(t.backTitle), 'For the event only');
  await fireEvent.press(screen.getByText('Robotics Club'));
  expect(screen.getByText('We build robots.')).toBeTruthy();
  await press(t.back);
  expect(screen.getByLabelText(t.backTitle).props.value).toBe('');
});

it('asks nothing for an approver with no department', async () => {
  mockAccess = { role: 'ad', isReviewer: true, needsDepartment: true, scopeError: null };
  await open();
  expect(mockQueueEnabled).toHaveBeenLastCalledWith(false);
  expect(screen.getByText(t.needsDepartment)).toBeTruthy();
});

it('says so when nothing waits', async () => {
  mockRequests = [];
  await open();
  expect(screen.getByText(t.done)).toBeTruthy();
});

it('keeps the open request and its note when an older one arrives', async () => {
  const view = await open();
  await press(t.back);
  await fireEvent.changeText(screen.getByLabelText(t.backTitle), 'Add the venue');
  mockRequests = [olderRequest, eventRequest];
  await view.rerender(
    <OfficeLook value>
      <ManageScreen />
    </OfficeLook>,
  );
  expect(screen.getByText('Old Draft')).toBeTruthy();
  expect(screen.queryByText('Written long ago.')).toBeNull();
  expect(screen.getByLabelText(t.backTitle).props.value).toBe('Add the venue');
});

it('says so when the open request was answered elsewhere, and opens no other', async () => {
  const view = await open();
  mockRequests = [clubRequest];
  await view.rerender(
    <OfficeLook value>
      <ManageScreen />
    </OfficeLook>,
  );
  expect(screen.getByText(t.gone)).toBeTruthy();
  expect(screen.queryByRole('button', { name: t.approve })).toBeNull();
});

it('keeps the list still while an answer is saving, then shows the refusal', async () => {
  let refuse: (error: Error) => void = () => {};
  mockDecide.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
  await open();
  await press(t.approve);
  await press(t.yes);
  await fireEvent.press(screen.getByText('Robotics Club'));
  expect(screen.queryByText('We build robots.')).toBeNull();
  await act(async () => refuse(new Error('request_not_pending')));
  expect(screen.getByText(strings.errors.request_not_pending)).toBeTruthy();
});

it('opens the request its address names', async () => {
  mockParams = { request: 'club-club-1' };
  await open();
  expect(screen.getByText('We build robots.')).toBeTruthy();
});

it('sends staff who approve nothing from the old address to their events', async () => {
  mockAccess = { role: 'faculty', isReviewer: false, needsDepartment: false, scopeError: null };
  await open();
  expect(mockRedirect).toHaveBeenCalledWith('/');
});

