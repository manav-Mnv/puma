import { defaultScheduler, notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react-native';

import AdScreen from '@/app/ad';
import { strings } from '@/lib/strings';

const mockRpc = jest.fn();
const mockFrom = jest.fn();
let mockUser: string | null = 'inst-admin';
let mockProfile: { id: string; role: string; department_id: number | null };
let mockAdminDepartments: number[];
let mockAdminInstitutes: number[];
let mockClubs: { id: string; name: string; description: string; department_id: number | null; institute_id: number | null; status: string }[];
let mockEvents: { id: string; title: string; club_id: string | null; department_id: number | null; institute_id: number | null; starts_at: string; status: string }[];
let eventFeedOrFilters: string[];

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  Link: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));
jest.mock('@/lib/api/session', () => ({
  useSession: () => ({ session: mockUser ? { user: { id: mockUser } } : null }),
}));
jest.mock('@/lib/api/admin', () => ({
  useDepartments: () => ({ data: [{ id: 7, label: 'CSE' }, { id: 9, label: 'Civil' }] }),
}));

const ok = (data: unknown) => ({ data, error: null });

/** Minimal PostgREST `.or()` evaluator for department_id.in.(...) and institute_id.in.(...). */
function matchesOr(row: { department_id: number | null; institute_id: number | null }, expr: string) {
  return expr.split('),').some((raw) => {
    const clause = raw.endsWith(')') ? raw : `${raw})`;
    const dept = clause.match(/^department_id\.in\.\(([^)]+)\)$/);
    if (dept) return row.department_id != null && dept[1].split(',').map(Number).includes(row.department_id);
    const inst = clause.match(/^institute_id\.in\.\(([^)]+)\)$/);
    if (inst) return row.institute_id != null && inst[1].split(',').map(Number).includes(row.institute_id);
    return false;
  });
}

let client: QueryClient;

beforeAll(() => notifyManager.setScheduler(queueMicrotask));
afterAll(() => notifyManager.setScheduler(defaultScheduler));

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  eventFeedOrFilters = [];
  mockUser = 'inst-admin';
  mockProfile = { id: 'inst-admin', role: 'ad', department_id: null };
  mockAdminDepartments = [];
  mockAdminInstitutes = [2];
  mockClubs = [
    { id: 'c-inst', name: 'PIET Guild', description: 'Institute-wide club', department_id: null, institute_id: 2, status: 'approved' },
    { id: 'c-other-inst', name: 'Pharmacy Club', description: 'Other institute', department_id: null, institute_id: 9, status: 'approved' },
    { id: 'c-dept', name: 'CSE Club', description: 'Department club', department_id: 7, institute_id: null, status: 'approved' },
  ];
  mockEvents = [
    {
      id: 'ev-inst',
      title: 'PIET Hackathon',
      club_id: 'c-inst',
      department_id: null,
      institute_id: 2,
      starts_at: '2027-02-01T10:00:00Z',
      status: 'published',
    },
    {
      id: 'ev-other-inst',
      title: 'Pharma Expo',
      club_id: 'c-other-inst',
      department_id: null,
      institute_id: 9,
      starts_at: '2027-02-02T10:00:00Z',
      status: 'published',
    },
    {
      id: 'ev-dept',
      title: 'CSE Workshop',
      club_id: 'c-dept',
      department_id: 7,
      institute_id: null,
      starts_at: '2027-02-03T10:00:00Z',
      status: 'published',
    },
  ];

  mockRpc.mockReset();
  mockFrom.mockReset();
  mockRpc.mockImplementation(async (name: string) => {
    if (name === 'my_admin_departments') return ok(mockAdminDepartments);
    if (name === 'my_admin_institutes') return ok(mockAdminInstitutes);
    if (name === 'review_queue') return ok([]);
    throw new Error(`Unexpected rpc: ${name}`);
  });
  mockFrom.mockImplementation((table: string) => {
    if (table === 'profiles') {
      return { select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(ok(mockProfile)) }) }) };
    }
    if (table === 'clubs') {
      return { select: () => ({ order: () => Promise.resolve(ok(mockClubs)) }) };
    }
    if (table === 'club_members') {
      return { select: () => Promise.resolve(ok([])) };
    }
    if (table === 'event_feed') {
      let rows = mockEvents;
      const chain = {
        select: () => chain,
        order: () => chain,
        limit: () => chain,
        eq: (col: 'department_id', val: number) => {
          rows = rows.filter((r) => r[col] === val);
          return chain;
        },
        in: (col: 'department_id', vals: number[]) => {
          rows = rows.filter((r) => r[col] != null && vals.includes(r[col]!));
          return chain;
        },
        or: (expr: string) => {
          eventFeedOrFilters.push(expr);
          rows = rows.filter((r) => matchesOr(r, expr));
          return chain;
        },
        then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
          Promise.resolve(ok(rows)).then(resolve, reject),
      };
      return chain;
    }
    throw new Error(`Unexpected table: ${table}`);
  });
});

afterEach(() => client.clear());

const show = () =>
  render(
    <QueryClientProvider client={client}>
      <AdScreen />
    </QueryClientProvider>,
  );

describe('AD page (/ad) for an institute admin', () => {
  it('shows institute-wide clubs and their events without needing a department', async () => {
    await show();
    await waitFor(() => expect(screen.getByText('PIET Hackathon')).toBeTruthy());

    expect(eventFeedOrFilters).toEqual(['institute_id.in.(2)']);
    expect(screen.queryByText(strings.portal.approverNoDepartment)).toBeNull();
    expect(screen.getByText('PIET Guild')).toBeTruthy();
    expect(screen.queryByText('Pharmacy Club')).toBeNull();
    expect(screen.queryByText('CSE Club')).toBeNull();
    expect(screen.queryByText('Pharma Expo')).toBeNull();
    expect(screen.queryByText('CSE Workshop')).toBeNull();
  });

  it('shows both department and institute-wide club events when the admin holds both scopes', async () => {
    mockAdminDepartments = [7];
    mockAdminInstitutes = [2];

    await show();
    await waitFor(() => {
      expect(screen.getByText('PIET Hackathon')).toBeTruthy();
      expect(screen.getByText('CSE Workshop')).toBeTruthy();
    });

    expect(eventFeedOrFilters).toEqual(['department_id.in.(7),institute_id.in.(2)']);
    expect(screen.getByText('PIET Guild')).toBeTruthy();
    expect(screen.getByText('CSE Club')).toBeTruthy();
    expect(screen.queryByText('Pharma Expo')).toBeNull();
    expect(screen.queryByText('Pharmacy Club')).toBeNull();
  });
});
