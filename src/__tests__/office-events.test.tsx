import { fireEvent, render, screen } from '@testing-library/react-native';

import HomeScreen from '@/app/(tabs)/index';
import { OfficeLook } from '@/hooks/use-theme';

let mockEvents: Record<string, unknown>[] = [];
let mockCampus: Record<string, unknown>[] = [];
let mockRole = 'faculty';
let mockPending = false;
let mockError: Error | null = null;
const mockRefetch = jest.fn();
let mockMenu: { items: { key: string; href: string }[]; waiting: number } = { items: [], waiting: 0 };

jest.mock('expo-router', () => {
  const { cloneElement } = jest.requireActual('react');
  return {
    Link: ({ href, children }: { href: string; children: React.ReactElement }) => cloneElement(children, { href }),
    router: { push: jest.fn(), navigate: jest.fn() },
  };
});
jest.mock('@/hooks/use-staff-menu', () => ({ useStaffMenu: () => mockMenu }));
jest.mock('@/lib/api/events', () => ({
  useEvents: () => ({ data: mockCampus, isPending: false, error: null, refetch: jest.fn() }),
}));
// The everyone-else list, and its filters, have their own tests (explore.test.tsx).
jest.mock('@/lib/api/explore', () => ({ usePlaces: () => ({}), useDayCounts: () => ({}) }));
jest.mock('@/lib/api/portal', () => ({
  useStaffEvents: () => ({
    data: mockPending || mockError ? undefined : mockEvents,
    isPending: mockPending,
    error: mockError,
    scopeError: null,
    isSuperAdmin: mockRole === 'super_admin',
    runs: (e: { creator_id: string }) => e.creator_id === 'me',
    refetch: mockRefetch,
  }),
}));

const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const event = (id: string, title: string, status: string, days: number, more: Record<string, unknown> = {}) => ({
  id,
  title,
  status,
  creator_id: 'me',
  organizer_name: 'Prof Mehta',
  venue: 'Hall 2',
  starts_at: at(days),
  ends_at: at(days + 0.05),
  registered_count: 3,
  seat_limit: null,
  remarks: null,
  ...more,
});

const show = () =>
  render(
    <OfficeLook value>
      <HomeScreen />
    </OfficeLook>,
  );
const pick = (name: RegExp) => fireEvent.press(screen.getByRole('radio', { name }));
const link = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name},`) });

beforeEach(() => {
  mockRole = 'faculty';
  mockPending = false;
  mockError = null;
  mockMenu = { items: [{ key: 'create', href: '/create' }], waiting: 0 };
  mockEvents = [
    event('1', 'Soon Talk', 'published', 2),
    event('2', 'Far Fest', 'published', 30, { seat_limit: 40 }),
    event('3', 'Queued Quiz', 'pending', 5),
    event('4', 'Returned Race', 'rejected', 6, { remarks: 'Change the hall' }),
    event('5', 'Draft Day', 'draft', 7),
    event('6', 'Old Show', 'completed', -9),
    event('7', 'Dropped Dance', 'cancelled', -3),
    event('8', 'Someone’s Draft', 'draft', 8, { creator_id: 'them' }),
  ];
  mockCampus = [event('9', 'Campus Carnival', 'published', 3, { creator_id: 'them' })];
});

describe('the staff list of events', () => {
  it('shows what is coming, grouped by date, with registrations and links', async () => {
    await show();
    expect(screen.getByText('Next 7 days')).toBeTruthy();
    expect(screen.getByText('Later')).toBeTruthy();
    expect(screen.getByText('3 registered')).toBeTruthy();
    expect(screen.getByText('3 of 40 seats')).toBeTruthy();
    expect(link('Soon Talk').props.href).toBe('/event/1');
    expect(screen.queryByText('Queued Quiz')).toBeNull();
  });

  it('keeps each list to its own events', async () => {
    await show();
    await pick(/^Waiting \(1\)/);
    expect(screen.getByText('Queued Quiz')).toBeTruthy();
    expect(screen.queryByText('Soon Talk')).toBeNull();

    await pick(/^To finish \(2\)/);
    expect(screen.getByText('Sent back: Change the hall')).toBeTruthy();
    expect(link('Returned Race').props.href).toBe('/create?id=4');
    expect(link('Draft Day').props.href).toBe('/create?id=5');
    expect(screen.queryByText('Someone’s Draft')).toBeNull();

    await pick(/^Finished$/);
    expect(screen.getByText('Old Show')).toBeTruthy();
    expect(screen.getByText('Cancelled')).toBeTruthy();

    await pick(/^Everything on campus/);
    expect(link('Campus Carnival').props.href).toBe('/event/9');
  });

  it('searches by event, host or place and says when nothing matches', async () => {
    await show();
    await fireEvent.changeText(screen.getByLabelText('Search by event, club or place'), 'far');
    expect(screen.getByText('Far Fest')).toBeTruthy();
    expect(screen.queryByText('Soon Talk')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search by event, club or place'), 'zzz');
    expect(screen.getByText('No event matches your search')).toBeTruthy();
  });

  it('points at returned events, or at approvals when some wait for this person', async () => {
    await show();
    expect(screen.getByText('1 event was sent back to you')).toBeTruthy();
    mockMenu = { items: [{ key: 'approvals', href: '/ad' }], waiting: 2 };
    await show();
    expect(screen.getByText('2 requests need your answer')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open approvals' })).toBeTruthy();
  });

  it('has no campus list for the super admin', async () => {
    mockRole = 'super_admin';
    await show();
    expect(screen.queryByRole('radio', { name: /Everything on campus/ })).toBeNull();
  });

  it('handles loading, failure with retry, and an empty list', async () => {
    mockPending = true;
    await show();
    expect(screen.queryByText('Nothing here right now')).toBeNull();

    mockPending = false;
    mockError = new Error('offline');
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(mockRefetch).toHaveBeenCalled();

    mockError = null;
    mockEvents = [];
    await show();
    expect(screen.getByText('Nothing here right now')).toBeTruthy();
  });
});
