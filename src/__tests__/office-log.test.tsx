import { fireEvent, render, screen } from '@testing-library/react-native';

import ChangeLogRoute from '@/app/admin/log';
import { OfficeLook } from '@/hooks/use-theme';
import type { LogEntry } from '@/lib/api/admin';
import { aboutLine, describe as linesOf } from '@/lib/change-log';
import { strings } from '@/lib/strings';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const entry = (id: number, action: string, extra: Partial<LogEntry> = {}): LogEntry => ({
  id,
  created_at: '2027-01-05T11:00:00Z',
  actor_name: 'Admin One',
  action,
  subject: null as unknown as string,
  person_name: null as unknown as string,
  details: {},
  ...extra,
});

let mockRole: string | undefined = 'super_admin';
let mockLog: object = {};
const mockMore = jest.fn();
const mockRefetch = jest.fn();
const mockEnabled = jest.fn();

jest.mock('@/lib/api/portal', () => ({
  usePortalAccess: () => ({ role: mockRole, isSuperAdmin: mockRole === 'super_admin' }),
}));
jest.mock('@/lib/api/admin', () => ({
  useChangeLog: (enabled: boolean) => {
    mockEnabled(enabled);
    return enabled ? mockLog : { data: undefined, isPending: true, fetchStatus: 'idle' };
  },
}));

const t = strings.office.log;
const loaded = (more: boolean, extra: object = {}) => ({
  data: {
    pages: [
      [
        entry(2, 'event_approved', { subject: 'Hack Night' }),
        entry(1, 'role_changed', { person_name: 'Asha Rao', details: { from: 'faculty', to: 'ad', department: 'CSE' } }),
      ],
    ],
  },
  error: null,
  isPending: false,
  fetchStatus: 'idle',
  hasNextPage: more,
  isFetchingNextPage: false,
  fetchNextPage: mockMore,
  refetch: mockRefetch,
  ...extra,
});
const open = () =>
  render(
    <OfficeLook value>
      <ChangeLogRoute />
    </OfficeLook>,
  );
const search = (text: string) => fireEvent.changeText(screen.getByLabelText(t.search), text);

beforeEach(() => {
  mockRole = 'super_admin';
  mockLog = loaded(false);
  mockMore.mockClear();
  mockRefetch.mockClear();
  mockEnabled.mockClear();
});

it('refuses everybody but the Super Admin and asks for nothing', async () => {
  mockRole = 'admin';
  await open();
  expect(screen.getByText(strings.office.states.blocked)).toBeTruthy();
  expect(mockEnabled).not.toHaveBeenCalledWith(true);
});

it('keeps the lines that hold the words typed, in any part of the line', async () => {
  await open();
  await search('asha');
  expect(screen.getByText('Asha Rao')).toBeTruthy();
  expect(screen.queryByText('Hack Night')).toBeNull();
  await search('EVENT APPROVED');
  expect(screen.getByText('Hack Night')).toBeTruthy();
  expect(screen.queryByText('Asha Rao')).toBeNull();
  await search('nothing like this');
  expect(screen.getByText(t.none)).toBeTruthy();
});

it('loads older changes by itself while searching, and says so before “nothing found”', async () => {
  mockLog = loaded(true);
  await open();
  expect(mockMore).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: strings.log.more })).toBeTruthy();
  await search('nothing like this');
  expect(mockMore).toHaveBeenCalled();
  expect(screen.getByText(t.searching)).toBeTruthy();
  expect(screen.queryByText(t.none)).toBeNull();
});

it('shows a failure with a way to try again, and does not keep asking', async () => {
  mockLog = loaded(true, { data: undefined, error: new Error('boom') });
  await open();
  await search('asha');
  expect(mockMore).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: strings.common.retry }));
  expect(mockRefetch).toHaveBeenCalled();
});

describe('the words of a line', () => {
  it('names the person, the part and the reason', () => {
    const helper = entry(1, 'helper_role_changed', {
      subject: 'Hack Night',
      person_name: 'Asha Rao',
      details: { role: 'coordinator', team_lead: true },
    });
    expect(aboutLine(helper)).toBe('Asha Rao, Hack Night');
    expect(linesOf(helper)).toEqual(['Coordinator', strings.log.teamLead]);
    expect(linesOf(entry(2, 'batch_changed', { details: { from: 2025, to: 2026, reason: 'Wrong year' } }))).toEqual([
      '2025 to 2026',
      'Wrong year',
    ]);
  });

  it('leaves out the stored word “event” of a download', () => {
    const download = entry(3, 'list_downloaded', { subject: 'event', details: { rows: 1 } });
    expect(aboutLine(download)).toBe('');
    expect(linesOf(download)).toEqual(['1 person in the list']);
  });
});
