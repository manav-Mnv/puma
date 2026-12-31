// The real change log hook under the staff page: a search walks older pages, and a failed or offline page loses nothing.
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { OfficeLog } from '@/components/office/log';
import { strings } from '@/lib/strings';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'boss' } } }) }));
jest.mock('@/lib/api/portal', () => ({ usePortalAccess: () => ({ role: 'super_admin', isSuperAdmin: true }) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const t = strings.office.log;

/** Ids from `from` downwards, as the database sends them: newest first. */
const rows = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: from - i,
    created_at: '2027-01-05T11:00:00Z',
    actor_name: 'Admin One',
    action: 'event_approved',
    subject: `Row ${from - i}`,
    person_name: null,
    details: {},
  }));
const ok = (data: unknown) => ({ data, error: null });

let client: QueryClient;
const open = () => {
  client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <OfficeLog />
    </QueryClientProvider>,
  );
};
const search = (text: string) => fireEvent.changeText(screen.getByLabelText(t.search), text);

beforeEach(() => mockRpc.mockReset());
afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
  client.clear();
});

it('walks every older page while searching', async () => {
  mockRpc.mockImplementation(async (_name: string, { p_before }: { p_before?: number }) =>
    ok(p_before === undefined ? rows(250, 100) : p_before === 151 ? rows(150, 100) : rows(50, 3)),
  );
  await open();
  await waitFor(() => expect(screen.getByText('Row 250')).toBeTruthy());
  await search('row 48');
  await waitFor(() => expect(screen.getByText('Row 48')).toBeTruthy());
  expect(mockRpc).toHaveBeenCalledTimes(3);
}, 30000);

it('keeps the lines when an older page fails, and asks for that page only again', async () => {
  let fail = true;
  mockRpc.mockImplementation(async (_name: string, { p_before }: { p_before?: number }) => {
    if (p_before === undefined) return ok(rows(250, 100));
    return fail ? { data: null, error: { message: 'boom' } } : ok(rows(150, 1));
  });
  await open();
  await waitFor(() => expect(screen.getByText('Row 250')).toBeTruthy());
  await search('row 150');
  await waitFor(() => expect(screen.getByRole('button', { name: strings.common.retry })).toBeTruthy());
  expect(screen.queryByText(t.none)).toBeNull();
  await search('row 250');
  expect(screen.getByText('Row 250')).toBeTruthy();

  fail = false;
  mockRpc.mockClear();
  await fireEvent.press(screen.getByRole('button', { name: strings.common.retry }));
  await search('row 150');
  await waitFor(() => expect(screen.getByText('Row 150')).toBeTruthy());
  expect(mockRpc).toHaveBeenCalledTimes(1);
}, 30000);

it('says it is offline instead of searching for ever', async () => {
  mockRpc.mockImplementation(async (_name: string, { p_before }: { p_before?: number }) =>
    ok(p_before === undefined ? rows(250, 100) : rows(150, 1)),
  );
  await open();
  await waitFor(() => expect(screen.getByText('Row 250')).toBeTruthy());
  await act(async () => onlineManager.setOnline(false));
  await search('row 150');
  await waitFor(() => expect(screen.getByText(strings.office.event.offline)).toBeTruthy());
  expect(screen.queryByText(t.searching)).toBeNull();
  expect(screen.queryByText(t.none)).toBeNull();
  await act(async () => onlineManager.setOnline(true));
  await waitFor(() => expect(screen.getByText('Row 150')).toBeTruthy());
}, 30000);
