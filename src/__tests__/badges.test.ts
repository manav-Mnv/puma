import { byMonth } from '@/lib/api/badges';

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
