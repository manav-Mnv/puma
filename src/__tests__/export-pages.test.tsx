import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { People } from '@/components/office/event-people';
import type { FeedEvent } from '@/lib/api/events';
import { shareCsv } from '@/lib/csv';

const mockRange = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (name: string) =>
      name === 'export_event_registrations'
        ? { range: (from: number, to: number) => mockRange(from, to) }
        : Promise.resolve({ data: [], error: null }),
  },
}));
jest.mock('@/lib/api/session', () => ({ useSession: () => ({ session: { user: { id: 'me' } } }) }));
jest.mock('@/lib/api/days', () => ({
  useEventDays: () => ({ data: [] }),
  useEventDayCounts: () => ({ data: [] }),
}));
jest.mock('@/lib/csv', () => ({ ...jest.requireActual('@/lib/csv'), shareCsv: jest.fn() }));

const people = (from: number, count: number, total: number) => ({
  data: Array.from({ length: count }, (_, i) => ({
    user_id: `u${from + i}`,
    full_name: `Student ${from + i}`,
    registered_at: '2026-01-01T05:00:00Z',
    days_attended: [],
    answers: {},
    total,
  })),
  error: null,
});

const event = { id: 'evt-1', registered_count: 1300, starts_at: '2099-01-01T00:00:00Z' } as FeedEvent;
const questions = { data: [], error: null, refetch: async () => ({ data: [], isError: false }) };

async function download() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const page = await render(
    <QueryClientProvider client={client}>
      <People event={event} full questions={questions as never} />
    </QueryClientProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Download list for Excel' }));
  return page;
}

beforeEach(() => jest.clearAllMocks());

test('1,300 people arrive in the file complete, in two pages', async () => {
  mockRange.mockImplementation((from: number) => Promise.resolve(people(from, from ? 300 : 1000, 1300)));
  await download();
  await waitFor(() => expect(shareCsv).toHaveBeenCalled());
  expect(mockRange.mock.calls).toEqual([[0, 999], [1000, 1999]]);
  const lines = ((shareCsv as jest.Mock).mock.calls[0][1] as string).split('\r\n');
  expect(lines).toHaveLength(1301);
  expect(lines[1300]).toContain('"Student 1299"');
});

test('a short second page refuses the file', async () => {
  mockRange.mockImplementation((from: number) =>
    Promise.resolve(people(from, from === 0 ? 1000 : from === 1000 ? 200 : 0, 1300)),
  );
  await download();
  await waitFor(() => expect(screen.getByText('The list did not download. Try again.')).toBeTruthy());
  expect(shareCsv).not.toHaveBeenCalled();
});
