import { byMonth, useMyBadges } from '@/lib/api/badges';
import { useMyCertificates } from '@/lib/api/certificates';
import { useMyTickets } from '@/lib/api/tickets';

jest.mock('@/lib/api/certificates', () => ({ useMyCertificates: jest.fn() }));
jest.mock('@/lib/api/tickets', () => ({ useMyTickets: jest.fn() }));
jest.mock('@/lib/api/session', () => ({ useSession: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('byMonth', () => {
  it('puts badges in their month, newest month first', () => {
    const won = [
      { title: 'Garba Night', date: '2026-10-12' },
      { title: 'Code Sprint', date: '2027-01-03' },
      { title: 'Robotics Day', date: '2026-10-30' },
    ];
    expect(byMonth(won, '2027-01-15')).toEqual([
      { key: '2027-01', titles: ['Code Sprint'] },
      { key: '2026-10', titles: ['Garba Night', 'Robotics Day'] },
    ]);
  });

  it('always has this month, even with no badges yet', () => {
    expect(byMonth([], '2027-01-01')).toEqual([{ key: '2027-01', titles: [] }]);
  });
});

describe('useMyBadges', () => {
  const certificate = (title: string, startsAt: string) => ({ snapshot: { event_title: title, event_starts_at: startsAt } });
  const ticket = (title: string, startsAt: string) => ({ checkedInAt: startsAt, event: { title, starts_at: startsAt } });
  const give = (certificates: unknown, tickets: unknown) => {
    (useMyCertificates as jest.Mock).mockReturnValue(certificates);
    (useMyTickets as jest.Mock).mockReturnValue(tickets);
  };

  it('counts a weekly event again, but one event only once', () => {
    give(
      { data: [certificate('Weekly Meetup', '2026-12-05T10:00:00Z')] },
      {
        data: {
          tickets: [ticket('Weekly Meetup', '2026-12-05T10:00:00Z'), ticket('Weekly Meetup', '2027-01-02T10:00:00Z')],
        },
      },
    );
    expect(useMyBadges().titles).toEqual(['Weekly Meetup', 'Weekly Meetup']);
  });

  it('reports a load that failed instead of no badges', () => {
    const boom = new Error('boom');
    give({ error: boom }, { data: { tickets: [] } });
    expect(useMyBadges().error).toBe(boom);
  });

  it('keeps showing saved badges when a refresh fails', () => {
    give({ data: [certificate('Code Sprint', '2027-01-03T10:00:00Z')], error: new Error('offline') }, { data: { tickets: [] } });
    expect(useMyBadges().error).toBeNull();
  });
});
