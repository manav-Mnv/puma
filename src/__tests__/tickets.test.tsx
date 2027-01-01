import { act, fireEvent, render, screen } from '@testing-library/react-native';

import TicketsScreen from '@/app/(tabs)/tickets';
import StudentScanScreen from '@/app/checkin/index';
import { checkinUrl } from '@/constants/links';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockOnScan: (e: { data: string }) => void = () => {};
let mockTickets: unknown = { tickets: [], offline: false };

jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    replace: (...a: unknown[]) => mockReplace(...a),
    back: jest.fn(),
    canGoBack: () => false,
  },
}));
jest.mock('expo-camera', () => ({
  CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: typeof mockOnScan }) => {
    mockOnScan = onBarcodeScanned;
    return null;
  },
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
}));
jest.mock('@/lib/api/tickets', () => ({
  ticketQrValue: (c: string) => `edge:ticket:${c}`,
  useMyTickets: () => ({ isPending: false, isRefetching: false, error: null, refetch: jest.fn(), data: mockTickets }),
}));

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const CODE = '3f2a9c0d1e4b5a6978879605a4b3c2d1';

beforeEach(() => jest.clearAllMocks());

describe('TicketsScreen', () => {
  it('points a student without tickets to events, and to the scanner', async () => {
    await render(<TicketsScreen />);
    expect(screen.getByText(/No tickets yet/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Scan to check in' }));
    expect(mockPush).toHaveBeenCalledWith('/checkin');
  });

  it('shows the QR, the typed code and the checked-in state, even offline', async () => {
    mockTickets = {
      offline: true,
      tickets: [
        {
          registrationId: 'r1',
          ticketCode: CODE,
          status: 'registered',
          checkedInAt: '2026-11-05T11:40:00Z',
          days: [],
          event: { id: ID, title: 'Swift Workshop', venue: 'Seminar Hall 2', starts_at: '2026-11-05T11:30:00Z', ends_at: '2026-11-05T13:30:00Z' },
        },
      ],
    };
    await render(<TicketsScreen />);
    expect(screen.getByLabelText('Ticket QR code for Swift Workshop')).toBeTruthy();
    expect(screen.getByTestId('ticket-code')).toHaveTextContent(CODE);
    expect(screen.getByText('✓ Checked in')).toBeTruthy();
    expect(screen.getByText(/Offline/)).toBeTruthy();
  });

  it('shows a waiting-list event without a QR code or ticket code', async () => {
    mockTickets = {
      offline: false,
      tickets: [
        {
          registrationId: 'r2',
          ticketCode: CODE,
          status: 'waiting',
          checkedInAt: null,
          days: [],
          event: { id: ID, title: 'Full Lab', venue: 'Lab 1', starts_at: '2026-11-05T11:30:00Z', ends_at: '2026-11-05T13:30:00Z' },
        },
      ],
    };
    await render(<TicketsScreen />);
    expect(screen.getByText('Waiting list')).toBeTruthy();
    expect(screen.queryByLabelText('Ticket QR code for Full Lab')).toBeNull();
    expect(screen.queryByTestId('ticket-code')).toBeNull();
  });
});

describe('a ticket for several days', () => {
  it('marks the days the person came, and only those', async () => {
    mockTickets = {
      offline: false,
      tickets: [
        {
          registrationId: 'r3',
          ticketCode: CODE,
          status: 'registered',
          checkedInAt: '2026-11-05T11:40:00Z',
          days: [
            { id: 1, day_no: 1, label: null, starts_at: '2026-11-05T04:30:00Z', ends_at: '2026-11-05T06:30:00Z', came: true },
            { id: 2, day_no: 2, label: 'Demos', starts_at: '2026-11-06T04:30:00Z', ends_at: '2026-11-06T06:30:00Z', came: false },
          ],
          event: { id: ID, title: 'Robot Camp', venue: 'Lab 1', starts_at: '2026-11-05T04:30:00Z', ends_at: '2026-11-06T06:30:00Z' },
        },
      ],
    };
    await render(<TicketsScreen />);
    expect(screen.getByText('Thu, 5 Nov – Fri, 6 Nov')).toBeTruthy();
    expect(screen.getByText('You came on 1 of 2 days')).toBeTruthy();
    expect(screen.getByLabelText(/Day 1.*Came/)).toBeTruthy();
    expect(screen.getByLabelText(/Day 2 · Demos.*Not checked in/)).toBeTruthy();
    expect(screen.queryByText('✓ Checked in')).toBeNull();
  });
});

describe('a ticket whose days could not load', () => {
  it('still shows the QR code, and claims no attendance', async () => {
    mockTickets = {
      offline: false,
      tickets: [
        {
          registrationId: 'r4',
          ticketCode: CODE,
          status: 'registered',
          checkedInAt: '2026-11-05T11:40:00Z',
          days: [],
          daysFailed: true,
          event: { id: ID, title: 'Robot Camp', venue: 'Lab 1', starts_at: '2026-11-05T04:30:00Z', ends_at: '2026-11-06T06:30:00Z' },
        },
      ],
    };
    await render(<TicketsScreen />);
    expect(screen.getByLabelText(/QR.*Robot Camp|Robot Camp.*QR/i)).toBeTruthy();
    expect(screen.getByText('Thu, 5 Nov – Fri, 6 Nov')).toBeTruthy();
    expect(screen.getByText('Could not load your days. Reload to try again.')).toBeTruthy();
    expect(screen.queryByText(/You came on/)).toBeNull();
    expect(screen.queryByText('✓ Checked in')).toBeNull();
  });
});

describe('StudentScanScreen', () => {
  it('goes from the projector QR to check-in without leaving the app, once', async () => {
    await render(<StudentScanScreen />);
    await act(async () => {
      mockOnScan({ data: checkinUrl(ID, CODE) });
      mockOnScan({ data: checkinUrl(ID, CODE) });
    });
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith(`/checkin/${ID}?c=${CODE}`);
  });

  it('refuses a foreign QR and lets the student try again', async () => {
    await render(<StudentScanScreen />);
    await act(async () => mockOnScan({ data: 'https://evil.example/checkin' }));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByText('That isn’t an EDGE check-in QR.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Scan again' }));
    expect(screen.queryByText('That isn’t an EDGE check-in QR.')).toBeNull();
  });
});
