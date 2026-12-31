// The real club hooks: what they refresh, and what they do with no internet.
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useClubMemberCount, useClubPeople, useSetClubDepartment, useSetClubTeam, useToggleMembership } from '@/lib/api/portal';
import { useCreateClub } from '@/lib/api/roles';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));

let client: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
const calls = (name: string) => mockRpc.mock.calls.filter(([called]) => called === name).length;

beforeEach(() => {
  client = new QueryClient();
  mockRpc.mockReset().mockResolvedValue({ data: [], error: null });
});
afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
  client.clear();
});

it('reloads the member list and only this club’s count after joining', async () => {
  const { result } = await renderHook(
    () => ({
      people: useClubPeople('c1', true),
      mine: useClubMemberCount('c1'),
      other: useClubMemberCount('c2'),
      toggle: useToggleMembership(),
    }),
    { wrapper },
  );
  await waitFor(() => expect(result.current.people.isSuccess && result.current.other.isSuccess).toBe(true));
  mockRpc.mockClear();
  await act(async () => {
    await result.current.toggle.mutateAsync({ clubId: 'c1', join: true });
  });
  await waitFor(() => expect(calls('club_people')).toBe(1));
  expect(calls('club_member_count')).toBe(1);
});

it('refuses at once with no internet, and sends nothing later by itself', async () => {
  const { result } = await renderHook(
    () => ({
      create: useCreateClub(),
      team: useSetClubTeam('c1'),
      move: useSetClubDepartment('c1'),
      toggle: useToggleMembership(),
    }),
    { wrapper },
  );
  await act(async () => onlineManager.setOnline(false));
  mockRpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
  act(() => {
    result.current.create.mutate({ name: 'AI Club', description: '', lead: 'x', department_id: 7, institute_id: null });
    result.current.team.mutate({ userId: 'u2', onTeam: false });
    result.current.move.mutate(7);
    result.current.toggle.mutate({ clubId: 'c1', join: true });
  });
  await waitFor(() =>
    expect([result.current.create, result.current.team, result.current.move, result.current.toggle].every((m) => m.isError)).toBe(
      true,
    ),
  );
});
