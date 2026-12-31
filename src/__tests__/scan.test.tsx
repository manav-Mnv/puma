import { act, fireEvent, render, screen } from '@testing-library/react-native';

import ScanScreen from '@/app/event/[id]/scan';
import { night, Themes } from '@/constants/theme';
import { setDarkMode } from '@/hooks/use-dark-mode';

const mockCheckIn = jest.fn();
let mockCountError: Error | null = null;

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ id: 'evt-1' }),
}));

jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: false }, jest.fn()],
}));

jest.mock('@/lib/api/events', () => ({
  useEvent: () => ({ data: { id: 'evt-1', title: 'Swift Workshop' } }),
}));

jest.mock('@/lib/api/tickets', () => ({
  useCheckedInCount: () => ({ data: mockCountError ? undefined : 4, error: mockCountError }),
  useCheckIn: () => ({ mutate: mockCheckIn, isPending: false }),
}));

beforeEach(() => {
  mockCheckIn.mockReset();
  mockCountError = null;
});

async function typeCode(code: string) {
  await fireEvent.changeText(screen.getByLabelText('Or type the ticket code'), code);
  await fireEvent.press(screen.getByRole('button', { name: 'Check in' }));
}

describe('ScanScreen', () => {
  it('shows the live count and asks for camera permission', async () => {
    await render(<ScanScreen />);
    expect(screen.getByText('4 checked in')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Allow camera' })).toBeTruthy();
  });

  it('confirms a check-in with the student name and Unverified tag', async () => {
    mockCheckIn.mockImplementation((_code, { onSuccess }) =>
      onSuccess({ status: 'ok', full_name: 'Ravi Shah', student_id: '25UG030303', verification_status: 'unverified' })
    );
    await render(<ScanScreen />);
    await typeCode('abc123');
    expect(mockCheckIn).toHaveBeenCalledWith('abc123', expect.anything());
    expect(screen.getByText('✓ Checked in')).toBeTruthy();
    expect(screen.getByText('Ravi Shah')).toBeTruthy();
    expect(screen.getByText('25UG030303')).toBeTruthy();
    expect(screen.getByText('Unverified')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Scan next' }));
    expect(screen.getByLabelText('Or type the ticket code')).toBeTruthy();
  });

  it('warns on a duplicate scan', async () => {
    mockCheckIn.mockImplementation((_code, { onSuccess }) =>
      onSuccess({ status: 'already', full_name: 'Ravi Shah', student_id: '25UG030303', verification_status: 'verified' })
    );
    await render(<ScanScreen />);
    await typeCode('abc123');
    expect(screen.getByText('⚠ Already checked in')).toBeTruthy();
  });

  it('keeps the duplicate screen yellow in dark mode, never green like a yes', async () => {
    mockCheckIn.mockImplementation((_code, { onSuccess }) =>
      onSuccess({ status: 'already', full_name: 'Ravi Shah', student_id: '25UG030303', verification_status: 'verified' })
    );
    await act(async () => setDarkMode(true));
    await render(<ScanScreen />);
    await typeCode('abc123');
    const page = JSON.stringify(screen.toJSON());
    await act(async () => setDarkMode(false));
    expect(page).toContain(Themes.day.background);
    expect(page).not.toContain(night.background);
  });

  it('shows a friendly error for a ticket from another event', async () => {
    mockCheckIn.mockImplementation((_code, { onError }) => onError(new Error('wrong_event')));
    await render(<ScanScreen />);
    await typeCode('abc123');
    expect(screen.getByText('✕ This ticket is for a different event.')).toBeTruthy();
  });

  it('shows a clear message and hides scanner when a helper is removed', async () => {
    mockCountError = new Error('not_event_organizer');
    await render(<ScanScreen />);
    expect(screen.getByText('You no longer have scanner access for this event.')).toBeTruthy();
    expect(screen.queryByLabelText('Or type the ticket code')).toBeNull();
  });

  it('locks the scanner if helper access is revoked mid-session on scan', async () => {
    mockCheckIn.mockImplementation((_code, { onError }) => onError(new Error('not_event_organizer')));
    await render(<ScanScreen />);
    await typeCode('abc123');
    expect(screen.getByText('You no longer have scanner access for this event.')).toBeTruthy();
    expect(screen.queryByLabelText('Or type the ticket code')).toBeNull();
  });
});
