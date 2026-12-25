import { eventTimes, formatClock, toIstParts, formatEventDate, istToIso } from '../datetime';

describe('istToIso', () => {
  it('converts IST wall time to UTC', () => {
    expect(istToIso('2026-11-05', '17:30')).toBe('2026-11-05T12:00:00.000Z');
    expect(istToIso('2026-11-05', '0:15')).toBe('2026-11-04T18:45:00.000Z');
  });

  it('rejects malformed or impossible input', () => {
    expect(istToIso('05-11-2026', '17:30')).toBeNull();
    expect(istToIso('2026-02-31', '10:00')).toBeNull();
    expect(istToIso('2026-11-05', '25:00')).toBeNull();
    expect(istToIso('2026-11-05', '')).toBeNull();
  });
});

describe('formatEventDate', () => {
  it('formats in IST regardless of device timezone', () => {
    // 20:00 UTC on 4 Nov is 01:30 on 5 Nov in India
    expect(formatEventDate('2026-11-04T20:00:00.000Z')).toMatch(/5 Nov/);
  });
});

describe('eventTimes', () => {
  it('keeps a normal event on one day', () => {
    expect(eventTimes('2026-11-05', '17:00', '19:00')).toEqual({
      startsAt: '2026-11-05T11:30:00.000Z',
      endsAt: '2026-11-05T13:30:00.000Z',
      overnight: false,
    });
  });
  it('lets a garba night end after midnight, across a year end too', () => {
    expect(eventTimes('2026-12-31', '20:00', '01:00')).toEqual({
      startsAt: '2026-12-31T14:30:00.000Z',
      endsAt: '2026-12-31T19:30:00.000Z',
      overnight: true,
    });
  });
  it('treats a longer wrap as a typing mistake', () => {
    expect(eventTimes('2026-11-05', '17:00', '16:00')).toBeNull();
    expect(eventTimes('2026-11-05', '17:00', '17:00')).toBeNull();
  });
  it('round-trips through IST parts', () => {
    expect(toIstParts('2026-11-05T19:00:00Z')).toEqual({ date: '2026-11-06', time: '00:30' });
  });
  it('writes clock times people read', () => {
    expect([formatClock('00:05'), formatClock('12:00'), formatClock('17:30')]).toEqual(['12:05 am', '12:00 pm', '5:30 pm']);
  });
});
