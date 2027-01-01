import { fetchTickets } from '@/lib/api/tickets';

type Result = { data: unknown; error: Error | null };
let mockTables: Record<string, Result> = {};
const mockAsked: Record<string, unknown[]> = {};

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        in: (column: string, values: unknown[]) => {
          if (column !== 'status') mockAsked[`${table}.${column}`] = values;
          return query;
        },
        then: (done: (r: Result) => unknown) => Promise.resolve(mockTables[table]).then(done),
      };
      return query;
    },
  },
}));

const ok = (data: unknown) => ({ data, error: null });
const day = (id: number, event_id: string) => ({
  id, event_id, day_no: id, label: null, starts_at: '2099-01-01T04:30:00Z', ends_at: '2099-01-01T06:30:00Z',
});

beforeEach(() => {
  mockTables = {
    registrations: ok([
      { id: 'r1', event_id: 'camp', ticket_code: 'a', status: 'registered' },
      { id: 'r2', event_id: 'old', ticket_code: 'b', status: 'registered' },
    ]),
    event_feed: ok([
      { id: 'camp', starts_at: '2099-01-01T04:30:00Z', ends_at: '2099-01-02T06:30:00Z' },
      { id: 'old', starts_at: '2020-01-01T04:30:00Z', ends_at: '2020-01-01T06:30:00Z' },
    ]),
    attendance: ok([
      { id: 'a1', registration_id: 'r1', checked_in_at: '2099-01-01T04:40:00Z' },
      { id: 'a2', registration_id: 'r2', checked_in_at: '2020-01-01T04:40:00Z' },
    ]),
    event_days: ok([day(1, 'camp'), day(2, 'camp')]),
    attendance_days: ok([{ attendance_id: 'a1', event_day_id: 2 }]),
  };
});

it('marks the days from the database, asking only about upcoming events', async () => {
  const tickets = await fetchTickets('me');
  expect(tickets.map((t) => t.registrationId)).toEqual(['r1']);
  expect(tickets[0].days.map((d) => d.came)).toEqual([false, true]);
  expect(tickets[0].daysFailed).toBe(false);
  expect(mockAsked['attendance_days.attendance_id']).toEqual(['a1']);
});

it.each(['event_days', 'attendance_days'])('keeps the ticket when %s cannot be read', async (table) => {
  mockTables[table] = { data: null, error: new Error('offline') };
  const [ticket] = await fetchTickets('me');
  expect(ticket.ticketCode).toBe('a');
  expect(ticket.daysFailed).toBe(true);
  expect(ticket.days.every((d) => d.came === undefined)).toBe(true);
});
