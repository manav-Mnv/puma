import { fireEvent, render, screen } from '@testing-library/react-native';

import { EventPageContent } from '@/components/event-page-content';

const empty = {
  speakers: [],
  agenda: [],
  faqs: [],
  contact: null,
  contactPhone: null,
  team: [],
  failed: false,
  retry: jest.fn(),
};
let mockPage: Record<string, unknown> = empty;
jest.mock('@/lib/api/event-page', () => ({ useEventPageContent: () => mockPage }));

jest.mock('@/components/team-consent', () => ({ TeamConsent: () => null }));

const days = [
  { id: 10, day_no: 1 },
  { id: 11, day_no: 2 },
];

beforeEach(() => {
  mockPage = empty;
});

it('shows nothing when nobody filled anything in', async () => {
  await render(<EventPageContent eventId="e1" days={days} />);
  expect(screen.queryByRole('header')).toBeNull();
});

it('shows every filled part, and an answer after its question is pressed', async () => {
  mockPage = {
    ...empty,
    speakers: [{ id: 's1', name: 'Neha Shah', designation: 'Professor', topic: 'Robots' }],
    faqs: [{ id: 'f1', question: 'Is it free?', answer: 'Yes, it is.' }],
    contact: { name: 'Ravi', email: 'ravi@example.com' },
    contactPhone: '9876543210',
    team: [{ full_name: 'Asha', role: 'event_admin', is_team_lead: false, phone: null, is_me: true }],
  };
  await render(<EventPageContent eventId="e1" days={days} />);
  expect(screen.getByText('Neha Shah')).toBeTruthy();
  expect(screen.getByText('Asha (you)')).toBeTruthy();
  expect(screen.getByText('Organiser')).toBeTruthy();
  expect(screen.getByText('9876543210')).toBeTruthy();
  expect(screen.queryByText('Yes, it is.')).toBeNull();
  await fireEvent.press(screen.getByText('Is it free?'));
  expect(screen.getByText('Yes, it is.')).toBeTruthy();
});

it('puts the agenda in day order and can show one day', async () => {
  mockPage = {
    ...empty,
    agenda: [
      { id: 'a2', event_day_id: 11, start_time: '09:00:00', end_time: null, title: 'Second morning', room: null },
      { id: 'a1', event_day_id: 10, start_time: '17:30:00', end_time: '18:00:00', title: 'Opening', room: 'Hall 2' },
    ],
  };
  await render(<EventPageContent eventId="e1" days={days} />);
  const titles = screen.getAllByText(/Opening|Second morning/).map((node) => node.props.children);
  expect(titles).toEqual(['Opening', 'Second morning']);
  expect(screen.getByText(/5:30/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Day 2' }));
  expect(screen.queryByText('Opening')).toBeNull();
});
