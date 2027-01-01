import { fireEvent, render, screen } from '@testing-library/react-native';

import { TeamConsent } from '@/components/team-consent';

let mockPlace: { show_me: boolean; show_phone: boolean } | null = null;
const mockSet = jest.fn();
jest.mock('@/lib/api/event-page', () => ({
  useMyTeamPlace: () => ({ data: mockPlace, isError: false, refetch: jest.fn() }),
  useSetMyVisibility: () => ({ mutateAsync: mockSet }),
}));

const box = (name: string) => screen.queryByRole('checkbox', { name });
const NAME = 'Show my name on the event page';
const PHONE = 'Show my mobile number to people who registered';

beforeEach(() => jest.clearAllMocks());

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
