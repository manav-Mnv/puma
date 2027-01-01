import { act, fireEvent, render, screen } from '@testing-library/react-native';

import SuperScreen from '@/app/super';
import { OfficeLook } from '@/hooks/use-theme';
import { shareCsv } from '@/lib/csv';
import { strings } from '@/lib/strings';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/lib/csv', () => ({ ...jest.requireActual('@/lib/csv'), shareCsv: jest.fn() }));

let mockNumbers: object = {};
const mockRefetch = jest.fn();
jest.mock('@/lib/api/portal', () => ({
  useDepartmentNumbers: () => ({ data: undefined, error: null, fetchStatus: 'idle', refetch: mockRefetch, ...mockNumbers }),
  usePortalAccess: () => ({ isSuperAdmin: false }),
  usePlatformStats: () => ({ data: undefined, error: null, isPending: false }),
}));

const row = (
  institute_id: number | null,
  institute_name: string | null,
  department_id: number | null,
  department_name: string | null,
  events: number,
  registered: number,
  came: number,
) => ({ institute_id, institute_name, department_id, department_name, events, registered, came });

const rows = [
  row(null, null, null, null, 1, 0, 0),
  row(null, null, 9, 'Tinkering Hub', 1, 4, 1),
  row(1, 'PIET', null, null, 1, 2, 2),
  row(1, 'PIET', 3, 'CSE', 2, 10, 7),
];

const t = strings.office.numbers;
const open = () =>
  render(
    <OfficeLook value>
      <SuperScreen />
    </OfficeLook>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockNumbers = { data: rows };
});

it('shows each place with its counts and the totals', async () => {
  await open();
  expect(screen.getByText(t.summary(5, 16, 10))).toBeTruthy();
  expect(screen.getByText(t.wholeUniversity)).toBeTruthy();
  expect(screen.getByText(t.wholeInstitute)).toBeTruthy();
  expect(screen.getByText(t.university)).toBeTruthy();
  expect(screen.getByText(t.share(70))).toBeTruthy();
  expect(screen.getByText(t.noShare)).toBeTruthy();
});

it('downloads the same numbers', async () => {
  await open();
  await act(async () => void (await fireEvent.press(screen.getByRole('button', { name: t.download }))));
  const [name, file] = (shareCsv as jest.Mock).mock.calls[0];
  expect(name).toMatch(/^edge-numbers-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(file.split('\r\n')).toEqual([
    '"Institute","Department","Events","Registered","Came"',
    '"","Whole university","1","0","0"',
    '"University","Tinkering Hub","1","4","1"',
    '"PIET","Whole institute","1","2","2"',
    '"PIET","CSE","2","10","7"',
  ]);
});

it('says when nothing has finished, with nothing to download', async () => {
  mockNumbers = { data: [] };
  await open();
  expect(screen.getByText(t.none)).toBeTruthy();
  expect(screen.queryByRole('button', { name: t.download })).toBeNull();
});

it('is closed to someone the database refuses', async () => {
  mockNumbers = { error: new Error('not_allowed_to_see_numbers') };
  await open();
  expect(screen.getByText(strings.office.states.blocked)).toBeTruthy();
  expect(screen.queryByRole('button', { name: t.download })).toBeNull();
});

it('offers another try after a failure', async () => {
  mockNumbers = { error: new Error('boom') };
  await open();
  await fireEvent.press(screen.getByRole('button', { name: strings.common.retry }));
  expect(mockRefetch).toHaveBeenCalled();
});

it('keeps the Super Admin console on phones', async () => {
  await render(<SuperScreen />);
  expect(screen.getByText(strings.errors.not_super_admin)).toBeTruthy();
});
