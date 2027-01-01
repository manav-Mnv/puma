import { fireEvent, render, screen } from '@testing-library/react-native';

import { TeamConsent } from '@/components/team-consent';

type Place = { show_me: boolean; show_phone: boolean } | null;
let mockPlace: Place = null;
// What the database holds, when it differs from the screen.
let mockNow: Place | undefined;
const mockSet = jest.fn();
jest.mock('@/lib/api/event-page', () => ({
  useMyTeamPlace: () => ({
    data: mockPlace,
    isError: false,
    refetch: async () => ({ data: mockNow === undefined ? mockPlace : mockNow }),
  }),
  useSetMyVisibility: () => ({ mutateAsync: mockSet }),
}));

const box = (name: string) => screen.queryByRole('checkbox', { name });
const NAME = 'Show my name on the event page';
const PHONE = 'Show my mobile number to people who registered';

beforeEach(() => {
  jest.clearAllMocks();
  mockNow = undefined;
});

it('shows nothing to someone who is not on the team', async () => {
  mockPlace = null;
  await render(<TeamConsent eventId="e1" />);
  expect(box(NAME)).toBeNull();
});

it('offers the number only once the name shows', async () => {
  mockPlace = { show_me: false, show_phone: false };
  await render(<TeamConsent eventId="e1" />);
  expect(box(PHONE)).toBeNull();
  await fireEvent.press(box(NAME)!);
  expect(mockSet).toHaveBeenCalledWith({ showMe: true, showPhone: false });
});

it('takes the number away with the name', async () => {
  mockPlace = { show_me: true, show_phone: true };
  await render(<TeamConsent eventId="e1" />);
  await fireEvent.press(box(NAME)!);
  expect(mockSet).toHaveBeenCalledWith({ showMe: false, showPhone: false });
});

it('does not show a name again that was hidden somewhere else', async () => {
  mockPlace = { show_me: true, show_phone: true };
  mockNow = { show_me: false, show_phone: false };
  await render(<TeamConsent eventId="e1" />);
  await fireEvent.press(box(PHONE)!);
  expect(mockSet).not.toHaveBeenCalled();
  expect(screen.getByText('This was changed somewhere else. Check the ticks and choose again.')).toBeTruthy();
});
