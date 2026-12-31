import { defaultScheduler, notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';

import type { FeedEvent } from '@/lib/api/events';
import { useStaffEvents } from '@/lib/api/portal';

const mockRpc = jest.fn();
const mockFrom = jest.fn();
let mockUser: string | null = null;

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));
jest.mock('@/lib/api/session', () => ({
  useSession: () => ({ session: mockUser ? { user: { id: mockUser } } : null }),
}));

const ok = (data: unknown) => ({ data, error: null });
const denied = (message: string) => ({ data: null, error: { message } });
const event = (more: Partial<FeedEvent>): FeedEvent => ({
  id: 'ev-x',
  title: 'Event',
  description: '',
  venue: 'Hall',
  starts_at: '2027-02-01T10:00:00Z',
  ends_at: '2027-02-01T12:00:00Z',
  department_id: null,
  institute_id: null,
  club_id: null,
  creator_id: 'someone-else',
  creator_role: 'faculty',
  organizer_name: 'Host',
  status: 'published',
  is_verified: true,
  cover_url: null,
  created_at: '2027-01-01T00:00:00Z',
  registered_count: 0,
  waiting_count: 0,
  seat_limit: null,
  remarks: null,
  helper_limit: null,
  cert_min_days: null,
  guests_allowed: false,
  late_registration: false,
  ...more,
});

type RecordedEventFeed = {
  or: string[];
  order: [string, unknown][];
  limit: number[];
};

let client: QueryClient;
let eventFeedQueries: RecordedEventFeed[];
let mockProfile: { id: string; role: string; department_id: number | null };
let mockClubRows: { id: string; name: string; status: string }[];
let mockMemberships: { club_id: string; is_team: boolean }[];
let mockRoles: { role: string; scope_type: string; scope_id: string | null; scope_name: string | null; is_team_lead: boolean }[];
let mockAdminDepartments: number[];
let mockAdminInstitutes: number[];
let mockEvents: FeedEvent[];

function Wrapper({ children }: PropsWithChildren) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeAll(() => notifyManager.setScheduler(queueMicrotask));
afterAll(() => notifyManager.setScheduler(defaultScheduler));

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  eventFeedQueries = [];
  mockUser = 'u-1';
  mockProfile = { id: 'u-1', role: 'faculty', department_id: 4 };
  mockClubRows = [];
  mockMemberships = [];
  mockRoles = [];
  mockAdminDepartments = [];
  mockAdminInstitutes = [];
  mockEvents = [event({ id: 'ev-1' })];
  mockRpc.mockReset();
  mockFrom.mockReset();

  mockFrom.mockImplementation((table: string) => {
    if (table === 'profiles') {
      return {
        select: () => ({
          eq: () => ({ maybeSingle: () => Promise.resolve(ok(mockProfile)) }),
        }),
      };
    }
    if (table === 'clubs') {
      return {
        select: () => ({ order: () => Promise.resolve(ok(mockClubRows)) }),
      };
    }
    if (table === 'club_members') {
      return {
        select: () => Promise.resolve(ok(mockMemberships)),
      };
    }
    if (table === 'event_feed') {
      const rec: RecordedEventFeed = { or: [], order: [], limit: [] };
      eventFeedQueries.push(rec);
      const chain = {
        select: () => chain,
        order: (col: string, opts: unknown) => {
          rec.order.push([col, opts]);
          return chain;
        },
        limit: (n: number) => {
          rec.limit.push(n);
          return chain;
        },
        or: (expr: string) => {
          rec.or.push(expr);
          return chain;
        },
        then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
          Promise.resolve(ok(mockEvents)).then(resolve, reject),
      };
      return chain;
    }
    throw new Error(`Unexpected table: ${table}`);
  });

  mockRpc.mockImplementation(async (name: string) => {
    if (name === 'my_roles') return ok(mockRoles);
    if (name === 'my_admin_departments') return ok(mockAdminDepartments);
    if (name === 'my_admin_institutes') return ok(mockAdminInstitutes);
    throw new Error(`Unexpected rpc: ${name}`);
  });
});

afterEach(() => client.clear());

describe('useStaffEvents', () => {
  it('asks only for events the faculty member created', async () => {
    mockUser = 'u-fac';
    mockProfile = { id: 'u-fac', role: 'faculty', department_id: 4 };

    const { result } = await renderHook(useStaffEvents, { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toEqual(mockEvents));

    expect(eventFeedQueries).toEqual([
      { or: ['creator_id.eq.u-fac'], order: [['starts_at', { ascending: false }]], limit: [200] },
    ]);
    expect(mockRpc).not.toHaveBeenCalledWith('my_admin_departments');
    expect(mockRpc).not.toHaveBeenCalledWith('my_admin_institutes');
    expect(result.current.isSuperAdmin).toBe(false);
    expect(result.current.runs(event({ creator_id: 'u-fac' }))).toBe(true);
    expect(result.current.runs(event({ creator_id: 'other', department_id: 4 }))).toBe(false);
  });

  it('asks for events of approved clubs where the user is on the team', async () => {
    mockUser = 'u-club';
    mockProfile = { id: 'u-club', role: 'club_lead', department_id: null };
    mockClubRows = [
      { id: 'c-approved', name: 'Robotics', status: 'approved' },
      { id: 'c-pending', name: 'Pending Club', status: 'pending' },
      { id: 'c-joined', name: 'Joined Only', status: 'approved' },
    ];
    mockMemberships = [
      { club_id: 'c-approved', is_team: true },
      { club_id: 'c-pending', is_team: true },
      { club_id: 'c-joined', is_team: false },
    ];

    const { result } = await renderHook(useStaffEvents, { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toEqual(mockEvents));

    expect(eventFeedQueries[0].or).toEqual(['creator_id.eq.u-club,club_id.in.(c-approved)']);
    expect(result.current.runs(event({ club_id: 'c-approved' }))).toBe(true);
    expect(result.current.runs(event({ club_id: 'c-pending' }))).toBe(false);
    expect(result.current.runs(event({ club_id: 'c-joined' }))).toBe(false);
  });

  it('asks for events in an area admin’s departments and institutes without making them editable', async () => {
    mockUser = 'u-ad';
    mockProfile = { id: 'u-ad', role: 'ad', department_id: 4 };
    mockAdminDepartments = [4, 7];
    mockAdminInstitutes = [2];

    const { result } = await renderHook(useStaffEvents, { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toEqual(mockEvents));

    expect(eventFeedQueries[0].or).toEqual(['creator_id.eq.u-ad,department_id.in.(4,7),institute_id.in.(2)']);
    expect(result.current.runs(event({ creator_id: 'other', department_id: 4 }))).toBe(false);
    expect(result.current.runs(event({ creator_id: 'other', institute_id: 2 }))).toBe(false);
    expect(result.current.runs(event({ creator_id: 'u-ad', department_id: 4 }))).toBe(true);
  });

  it('asks for events an area admin owns via institute scope only', async () => {
    mockUser = 'u-inst';
    mockProfile = { id: 'u-inst', role: 'ad', department_id: null };
    mockAdminDepartments = [];
    mockAdminInstitutes = [5];

    const { result } = await renderHook(useStaffEvents, { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toEqual(mockEvents));

    expect(eventFeedQueries[0].or).toEqual(['creator_id.eq.u-inst,institute_id.in.(5)']);
  });

  it('asks for events a helper has an event role on and marks only event_admin runnable', async () => {
    mockUser = 'u-help';
    mockProfile = { id: 'u-help', role: 'faculty', department_id: 4 };
    mockRoles = [
      { role: 'volunteer', scope_type: 'event', scope_id: 'ev-vol', scope_name: 'Talk', is_team_lead: false },
      { role: 'coordinator', scope_type: 'event', scope_id: 'ev-coord', scope_name: 'Quiz', is_team_lead: false },
      { role: 'event_admin', scope_type: 'event', scope_id: 'ev-adm', scope_name: 'Expo', is_team_lead: false },
      { role: 'club_admin', scope_type: 'club', scope_id: 'c-ignored', scope_name: 'Club', is_team_lead: false },
    ];

    const { result } = await renderHook(useStaffEvents, { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toEqual(mockEvents));

    expect(eventFeedQueries[0].or).toEqual(['creator_id.eq.u-help,id.in.(ev-vol,ev-coord,ev-adm)']);
    expect(result.current.runs(event({ id: 'ev-vol' }))).toBe(false);
    expect(result.current.runs(event({ id: 'ev-coord' }))).toBe(false);
    expect(result.current.runs(event({ id: 'ev-adm' }))).toBe(true);
  });

  it('asks for all events with no filter for a super admin', async () => {
    mockUser = 'u-super';
    mockProfile = { id: 'u-super', role: 'super_admin', department_id: null };
    mockRoles = [{ role: 'super_admin', scope_type: 'university', scope_id: null, scope_name: null, is_team_lead: false }];

    const { result } = await renderHook(useStaffEvents, { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toEqual(mockEvents));

    expect(eventFeedQueries).toEqual([{ or: [], order: [['starts_at', { ascending: false }]], limit: [200] }]);
    expect(result.current.isSuperAdmin).toBe(true);
  });

  it('reports scopeError when an area admin scope call fails', async () => {
    mockUser = 'u-ad-err';
    mockProfile = { id: 'u-ad-err', role: 'ad', department_id: null };
    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'my_roles') return ok([]);
      if (name === 'my_admin_departments') return denied('not_admin');
      if (name === 'my_admin_institutes') return ok([2]);
      throw new Error(`Unexpected rpc: ${name}`);
    });

    const { result } = await renderHook(useStaffEvents, { wrapper: Wrapper });
    await waitFor(() => expect(result.current.scopeError).toBeTruthy());
  });
});
