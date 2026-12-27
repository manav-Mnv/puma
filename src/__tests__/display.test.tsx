import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import CheckinDisplay from '@/app/event/[id]/display';
import { useCheckinCode } from '@/lib/api/tickets';
import { errorMessage } from '@/lib/strings';

const mockRpc = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ id: 'evt-1' }),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

jest.mock('@/lib/api/events', () => ({
  useEvent: () => ({ data: { id: 'evt-1', title: 'Swift Workshop' } }),
}));

jest.mock('@/lib/api/session', () => ({
  useSession: () => ({ session: { user: { id: 'u1' } } }),
}));

jest.mock('react-native-qrcode-svg', () => 'QRCode');

const clients: QueryClient[] = [];
function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  clients.push(client);
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function Probe() {
  const { query } = useCheckinCode('evt-1');
  return <CheckinDisplayHarness code={query.data ?? ''} />;
}

function CheckinDisplayHarness({ code }: { code: string }) {
  const { Text } = jest.requireActual('react-native');
  return <Text testID="code">{code}</Text>;
}

beforeEach(() => {
  mockRpc.mockReset();
});

afterEach(() => {
  jest.useRealTimers();
  clients.splice(0).forEach((c) => c.clear());
});

describe('CheckinDisplay and useCheckinCode', () => {
  it('automatically polls get_checkin_code every 20 seconds', async () => {
    jest.useFakeTimers();
    let n = 0;
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_checkin_code') return Promise.resolve({ data: `slot-${++n}`, error: null });
      return Promise.resolve({ data: 0, error: null });
    });

    const Wrapper = makeWrapper();
    await render(
      <Wrapper>
        <Probe />
      </Wrapper>
    );

    await waitFor(() => expect(screen.getByTestId('code')).toHaveTextContent('slot-1'));
    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    await waitFor(() => expect(screen.getByTestId('code')).toHaveTextContent('slot-2'));
    expect(mockRpc).toHaveBeenCalledWith('get_checkin_code', { p_event_id: 'evt-1' });
  });

  it('renders the projector display with live code and count', async () => {
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_checkin_code') return Promise.resolve({ data: '0123456789abcdef', error: null });
      if (fn === 'event_checked_in_count') return Promise.resolve({ data: 2, error: null });
      return Promise.resolve({ data: null, error: null });
    });

    const Wrapper = makeWrapper();
    await render(
      <Wrapper>
        <CheckinDisplay />
      </Wrapper>
    );

    await waitFor(() => expect(screen.getByText('2 checked in')).toBeTruthy());
    expect(screen.getByText(/Code updates every 20 seconds/)).toBeTruthy();
  });

  it('maps new T28 database errors to clear sentences', () => {
    expect(errorMessage(new Error('already_checked_in'))).toMatch(/already checked in/i);
    expect(errorMessage(new Error('checkin_code_expired'))).toMatch(/expired/i);
  });
});
