// Club members on the staff website: add by number, search, remove. With the real hooks.
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ClubRoute from '@/app/club/[id]/index';
import { OfficeLook } from '@/hooks/use-theme';
import { strings } from '@/lib/strings';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  useLocalSearchParams: () => ({ id: 'c1' }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const mockRpc = jest.fn();
let mockTables: Record<string, object[]> = {};
jest.mock('@/lib/supabase', () => {
  const query = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const step of ['select', 'order', 'eq', 'not', 'gte', 'limit']) chain[step] = () => chain;
    chain.then = (done: (value: object) => void) => done({ data: mockTables[table] ?? [], error: null });
    return chain;
  };
  return { supabase: { rpc: (...args: unknown[]) => mockRpc(...args), from: query } };
});
let mockRole = 'faculty';
jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/lib/api/profile', () => ({
  useInstitutes: () => ({ data: [] }),
  useMyProfile: () => ({ data: { id: 'me', role: mockRole } }),
}));
jest.mock('@/lib/api/roles', () => ({
  useMyRoles: () => ({ data: [] }),
  useMyAdminDepartments: () => ({ data: [], isPending: false }),
  useMyAdminInstitutes: () => ({ data: [], isPending: false }),
  useIsScopeAdmin: () => ({ data: false }),
}));

const t = strings.team;
let client: QueryClient;
let people: { user_id: string; full_name: string | null; id_ending: string; on_team: boolean }[] = [];
/** What the next add or remove answers. */
let answer: { data: unknown; error: { message: string } | null };

const person = (user_id: string, full_name: string, id_ending: string, on_team = false) => ({
  user_id,
  full_name,
  id_ending,
  on_team,
});
const club = { id: 'c1', name: 'Robotics Club', status: 'approved', lead_id: 'lead', department_id: 7, institute_id: null };

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const button = (name: string) => screen.queryByRole('button', { name });
const sent = (name: string) => mockRpc.mock.calls.filter(([called]) => called === name).map(([, args]) => args);

async function open(onTeam = true) {
  mockTables = { clubs: [club], club_members: onTeam ? [{ club_id: 'c1', is_team: true }] : [] };
  await render(
    <QueryClientProvider client={client}>
      <OfficeLook value>
        <ClubRoute />
      </OfficeLook>
    </QueryClientProvider>,
  );
  await screen.findByRole('header', { name: 'Robotics Club' });
  if (onTeam) await screen.findByRole('button', { name: t.addOpen });
}

async function add(number: string) {
  await press(t.addOpen);
  await type(t.number, number);
  await press(t.addSend);
}

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: Infinity } } });
  mockRole = 'faculty';
  people = [person('me', 'Asha', '0001', true), person('lead', 'Lata', '0002'), person('u3', 'Mira', '4321')];
  answer = { data: { user_id: 'u9', full_name: 'Nia', id_ending: '7788', already: false }, error: null };
  mockRpc.mockImplementation((name: string) =>
    Promise.resolve(
      name === 'club_people'
        ? { data: people, error: null }
        : name === 'add_club_member' || name === 'remove_club_member'
          ? answer
          : { data: name === 'club_past_events' ? [] : 3, error: null },
    ),
  );
});
afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
  client.clear();
});

describe('add a member by number', () => {
  it('sends the number, says who was added, clears the field and refreshes', async () => {
    await open();
    const refreshed = jest.spyOn(client, 'invalidateQueries');
    await add(' 25UG000009 ');
    await screen.findByText(t.added('Nia', '7788'));
    expect(sent('add_club_member')).toEqual([{ p_club_id: 'c1', p_number: '25UG000009' }]);
    expect(screen.getByLabelText(t.number).props.value).toBe('');
    expect(refreshed.mock.calls.map(([filter]) => filter?.queryKey)).toEqual([
      ['club-people', 'c1'],
      ['club-members', 'c1'],
      ['clubs'],
      ['change-log'],
    ]);
  });

  it('says when they are already a member', async () => {
    answer = { data: { user_id: 'u3', full_name: 'Mira', id_ending: '4321', already: true }, error: null };
    await open();
    await add('25UG000003');
    expect(await screen.findByText(t.already('Mira', '4321'))).toBeTruthy();
  });

  it.each([
    ['club_add_limit', strings.errors.club_add_limit],
    ['person_not_found', t.numberNotFound],
    ['person_not_verified', strings.errors.person_not_verified],
  ])('shows why it was refused and keeps the text: %s', async (message, shown) => {
    answer = { data: null, error: { message } };
    await open();
    await add('12345');
    expect(await screen.findByText(shown)).toBeTruthy();
    expect(screen.getByLabelText(t.number).props.value).toBe('12345');
  });

  it('closes on Cancel', async () => {
    await open();
    await press(t.addOpen);
    await press(strings.office.team.cancel);
    expect(screen.queryByLabelText(t.number)).toBeNull();
  });

  it('fails at once when offline', async () => {
    answer = { data: null, error: { message: 'TypeError: Failed to fetch' } };
    await open();
    await act(async () => onlineManager.setOnline(false));
    await add('25UG000009');
    expect(await screen.findByText(strings.errors.generic)).toBeTruthy();
    expect(sent('add_club_member')).toHaveLength(1);
  });
});

describe('search the members', () => {
  beforeEach(() => {
    people = Array.from({ length: 45 }, (_, i) => person(`u${i}`, `Member ${i + 1}.`, String(1000 + i)));
  });
  const rows = () => screen.queryAllByRole('button', { name: /^Remove from club: / }).length;

  it('shows 20 at a time, and a new search starts at the first 20', async () => {
    await open();
    expect(rows()).toBe(20);
    await press(t.showMore);
    expect(rows()).toBe(40);
    await type(t.search, 'member');
    expect(rows()).toBe(20);
    await press(t.showMore);
    await press(t.showMore);
    expect(rows()).toBe(45);
    expect(button(t.showMore)).toBeNull();
  });

  it('says that the list stops at 500 people', async () => {
    await open();
    expect(screen.queryByText(t.listLimit)).toBeNull();
    people = Array.from({ length: 500 }, (_, i) => person(`u${i}`, `Member ${i + 1}.`, String(1000 + i)));
    await act(async () => client.invalidateQueries({ queryKey: ['club-people', 'c1'] }));
    expect(await screen.findByText(t.listLimit)).toBeTruthy();
  });

  it('finds by name or ID ending, and says when nothing matches', async () => {
    await open();
    await type(t.search, ' MEMBER 33. ');
    expect(screen.getByText('Member 33.')).toBeTruthy();
    expect(rows()).toBe(1);
    await type(t.search, '1044');
    expect(screen.getByText('Member 45.')).toBeTruthy();
    expect(rows()).toBe(1);
    await type(t.search, 'zzz');
    expect(screen.getByText(t.noMatch)).toBeTruthy();
    expect(rows()).toBe(0);
  });
});

describe('remove a member', () => {
  const remove = () => press(`${t.removeMember}: Mira`);

  it('asks first, then sends, says so and refreshes', async () => {
    answer = { data: null, error: null };
    await open();
    await remove();
    expect(screen.getByText(t.removeMemberAsk('Mira'))).toBeTruthy();
    expect(sent('remove_club_member')).toEqual([]);
    const refreshed = jest.spyOn(client, 'invalidateQueries');
    // Gone from the list too: the message must outlive the row.
    people = people.filter((p) => p.user_id !== 'u3');
    await press(t.removeMemberYes);
    await waitFor(() => expect(button(`${t.removeMember}: Mira`)).toBeNull());
    expect(screen.getByText(t.memberRemoved('Mira'))).toBeTruthy();
    expect(sent('remove_club_member')).toEqual([{ p_club_id: 'c1', p_user_id: 'u3' }]);
    expect(refreshed.mock.calls.map(([filter]) => filter?.queryKey)).toEqual([
      ['club-people', 'c1'],
      ['club-members', 'c1'],
      ['clubs'],
      ['change-log'],
    ]);
  });

  it('never shows an old add message beside the remove message', async () => {
    await open();
    await add('25UG000009');
    await screen.findByText(t.added('Nia', '7788'));
    answer = { data: null, error: null };
    await remove();
    expect(screen.queryByText(t.added('Nia', '7788'))).toBeNull();
    await press(t.removeMemberYes);
    expect(await screen.findByText(t.memberRemoved('Mira'))).toBeTruthy();
  });

  it('takes someone who has already gone as removed', async () => {
    answer = { data: null, error: { message: 'not_club_member' } };
    await open();
    await remove();
    await press(t.removeMemberYes);
    expect(await screen.findByText(t.memberRemoved('Mira'))).toBeTruthy();
    expect(screen.queryByText(strings.errors.not_club_member)).toBeNull();
  });

  it('shows why the database refused', async () => {
    answer = { data: null, error: { message: 'club_lead_stays' } };
    await open();
    await remove();
    await press(t.removeMemberYes);
    expect(await screen.findByText(strings.errors.club_lead_stays)).toBeTruthy();
  });

  it('is not offered for the club’s lead', async () => {
    await open();
    expect(button(`${t.removeMember}: Mira`)).toBeTruthy();
    expect(button(`${t.removeMember}: Lata`)).toBeNull();
  });
});

it('offers neither add nor remove to someone who does not run the club', async () => {
  mockRole = 'student';
  await open(false);
  await waitFor(() => expect(screen.getByText(/3 members/)).toBeTruthy());
  expect(button(t.addOpen)).toBeNull();
  expect(screen.queryByRole('button', { name: /^Remove from club/ })).toBeNull();
  expect(sent('club_people')).toEqual([]);
});
