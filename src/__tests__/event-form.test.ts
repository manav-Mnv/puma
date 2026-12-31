import { dayFromRow, dayInput, dayProblems, goesLiveAtOnce, parseSeats } from '@/lib/event-form';

const now = Date.parse('2026-11-01T06:00:00Z');
const day = (date: string, start = '10:00', end = '12:00') => ({ date, start, end });

describe('which events go live without approval', () => {
  const base = { mine: true, adminDepartments: [4], adminInstitutes: [2] };
  it.each([
    ['my own event in my department', { departmentId: 4 }, true],
    ['my own event in my institute', { instituteId: 2 }, true],
    ['another department', { departmentId: 9, instituteId: 9 }, false],
    ['a university-wide event', {}, false],
    ['a club event in my department', { departmentId: 4, clubId: 'c1' }, false],
    ['somebody else’s event', { departmentId: 4, mine: false }, false],
  ])('%s', (_, event, live) => expect(goesLiveAtOnce({ ...base, ...event })).toBe(live));
});

describe('the days of an event', () => {
  it('turns IST times into server times', () => {
    expect(dayInput(day('2026-11-05', '17:00', '19:00'))).toEqual({
      starts_at: '2026-11-05T11:30:00.000Z',
      ends_at: '2026-11-05T13:30:00.000Z',
    });
  });

  it('keeps an untouched stored day exactly as stored, label included', () => {
    const row = { starts_at: '2026-10-01T11:30:00+00:00', ends_at: '2026-10-01T13:30:00+00:00', label: 'Heats' };
    expect(dayInput(dayFromRow(row))).toEqual(row);
    // Already started, but nobody moved it.
    expect(dayProblems([dayFromRow(row)], now)).toEqual([]);
  });

  it.each([
    [[day('')], 'date'],
    [[day('2026-11-05', '', '')], 'time'],
    [[day('2026-11-05', '17:00', '16:00')], 'time'],
    [[day('2026-11-05'), day('2026-11-05', '14:00', '15:00')], 'twice'],
    [[day('2026-11-06'), day('2026-11-05')], 'order'],
    [[day('2026-10-05')], 'past'],
  ])('refuses %j', (days, problem) => expect(dayProblems(days, now)).toEqual([problem]));

  it('reads seats as a whole number or no limit', () => {
    expect([parseSeats(''), parseSeats('40'), parseSeats('0'), parseSeats('2.5'), parseSeats('ten')]).toEqual([
      null,
      40,
      undefined,
      undefined,
      undefined,
    ]);
  });
});
