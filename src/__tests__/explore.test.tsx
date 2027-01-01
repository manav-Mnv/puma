import { fireEvent, render, screen } from '@testing-library/react-native';

import HomeScreen from '@/app/(tabs)/index';

const at = (days: number) => new Date(Date.parse('2099-11-05T04:30:00Z') + days * 86_400_000).toISOString();
const event = (id: string, title: string, more: Record<string, unknown>) => ({
  id, title, venue: 'Hall 2', registered_count: 0, starts_at: at(0), ends_at: at(0.1),
  institute_id: null, department_id: null, club_id: null, ...more,
});
let mockEvents: ReturnType<typeof event>[] = [];
let mockDayCounts: Record<string, { count: number; lastStartsAt: string }> = {};

// Staff at a computer get their own list (office-events.test.tsx).
jest.mock('@/components/office/events', () => ({ OfficeEvents: () => null }));
jest.mock('expo-router', () => {
  const { cloneElement } = jest.requireActual('react');
  return { Link: ({ children }: { children: React.ReactElement }) => cloneElement(children) };
});
jest.mock('@/lib/api/events', () => ({
  useEvents: () => ({ data: mockEvents, isPending: false, isRefetching: false, error: null, refetch: jest.fn() }),
}));
jest.mock('@/lib/api/explore', () => ({
  useDayCounts: () => ({ data: mockDayCounts, refetch: jest.fn() }),
  usePlaces: () => ({
    refetch: jest.fn(),
    data: {
      institutes: [{ id: 1, name: 'Institute of Technology' }, { id: 2, name: 'Institute of Design' }, { id: 3, name: 'Institute of Law' }],
      departments: [
        { id: 10, name: 'Computer', institute_id: 1 },
        { id: 20, name: 'Fashion', institute_id: 2 },
        { id: 30, name: 'Library', institute_id: null },
      ],
      clubs: [{ id: 'c1', name: 'Robotics Club', department_id: 10, institute_id: 1 }],
    },
  }),
}));

beforeEach(() => {
  mockDayCounts = {};
  mockEvents = [
    event('a', 'Robot night', { club_id: 'c1' }),
    event('b', 'Sewing day', { department_id: 20 }),
    event('d', 'Book fair', { department_id: 30 }),
  ];
});

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const pick = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));

describe('narrowing the events list', () => {
  it('offers only the places that have events', async () => {
    await render(<HomeScreen />);
    await press('Filter');
    expect(screen.getByRole('radio', { name: 'Institute of Technology' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Institute of Design' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Institute of Law' })).toBeNull();
  });

  it('shows one institute, counting a club event under its institute', async () => {
    await render(<HomeScreen />);
    await press('Filter');
    await pick('Institute of Technology');
    expect(screen.getByText('Robot night')).toBeTruthy();
    expect(screen.queryByText('Sewing day')).toBeNull();
    expect(screen.queryByText('Book fair')).toBeNull();
    // The other filters offer only what is inside that institute.
    expect(screen.queryByRole('radio', { name: 'Fashion' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Robotics Club' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filter (1)' })).toBeTruthy();
  });

  it('shows one department, even one that sits under no institute', async () => {
    await render(<HomeScreen />);
    await press('Filter');
    await pick('Library');
    expect(screen.getByText('Book fair')).toBeTruthy();
    expect(screen.queryByText('Robot night')).toBeNull();
  });

  it('shows one club, and clears again', async () => {
    await render(<HomeScreen />);
    await press('Filter');
    await pick('Robotics Club');
    expect(screen.queryByText('Sewing day')).toBeNull();
    await press('Clear filters');
    expect(screen.getByText('Sewing day')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filter' })).toBeTruthy();
  });

  it('forgets the department when the institute changes', async () => {
    await render(<HomeScreen />);
    await press('Filter');
    await pick('Computer');
    await press('Clear filters');
    await pick('Computer');
    await pick('Institute of Technology');
    await pick('Institute of Design');
    expect(screen.getByText('Sewing day')).toBeTruthy();
  });

  it('offers no filter when no event belongs anywhere', async () => {
    mockEvents = [event('z', 'Open day', {})];
    await render(<HomeScreen />);
    expect(screen.queryByRole('button', { name: /Filter/ })).toBeNull();
  });
});

describe('how long an event is', () => {
  it('says the number of days for a several-day event, and nothing for one day', async () => {
    mockDayCounts = { a: { count: 3, lastStartsAt: at(2) } };
    await render(<HomeScreen />);
    expect(screen.getByText('Thu, 5 Nov – Sat, 7 Nov · 3 days')).toBeTruthy();
    expect(screen.queryByText(/1 days/)).toBeNull();
  });

  it('never shows a long event as one day when the counts are missing', async () => {
    mockEvents = [event('a', 'Robot camp', { ends_at: at(2) })];
    await render(<HomeScreen />);
    expect(screen.getByText('Thu, 5 Nov – Sat, 7 Nov')).toBeTruthy();
  });
});
