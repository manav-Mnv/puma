// Campus time is always IST (UTC+05:30, no daylight saving), whatever the
// device timezone is.

const IST = 'Asia/Kolkata';

/** Builds an ISO timestamp from IST date ("2026-11-05") and time ("17:30") text. Null if invalid. */
export function istToIso(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!d || !t) return null;
  const [year, month, day, hour, minute] = [d[1], d[2], d[3], t[1], t[2]].map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const utc = new Date(Date.UTC(year, month - 1, day, hour, minute) - 330 * 60 * 1000);
  // Reject dates that rolled over (e.g. 2026-02-31).
  const check = new Date(utc.getTime() + 330 * 60 * 1000);
  if (check.getUTCDate() !== day || check.getUTCMonth() !== month - 1) return null;
  return utc.toISOString();
}

export function formatEventDate(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso));
}

/** "Thu, 5 Nov – Sat, 7 Nov", for an event's first and last day. */
export function formatDayRange(firstIso: string, lastIso: string): string {
  return `${formatEventDate(firstIso)} – ${formatEventDate(lastIso)}`;
}

/** Longer than a day. An event that only runs past midnight is still one evening. */
export function lastsDays(firstIso: string, lastIso: string): boolean {
  return Date.parse(lastIso) - Date.parse(firstIso) > 24 * 3600_000;
}

/** "5 Nov, 5:00 pm" in IST. */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatEventTimeRange(startIso: string, endIso: string): string {
  const time = new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit' });
  return `${time.format(new Date(startIso))} – ${time.format(new Date(endIso))}`;
}

/** An India clock time from the database, "17:30:00" → "5:30 pm". */
export function formatClockTime(clock: string): string {
  const iso = istToIso('2000-01-01', clock.slice(0, 5));
  if (!iso) return clock;
  return new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

/** "2026-11-05T11:30:00Z" → { date: "2026-11-05", time: "17:00" } in IST. */
export function toIstParts(iso: string): { date: string; time: string } {
  const ist = new Date(new Date(iso).getTime() + 330 * 60 * 1000).toISOString();
  return { date: ist.slice(0, 10), time: ist.slice(11, 16) };
}

export function istToday(): string {
  return toIstParts(new Date(Date.now()).toISOString()).date;
}

/** Calendar arithmetic on "YYYY-MM-DD" text. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** "2026-11" → "November 2026". */
export function formatMonth(month: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
}

/** "2026-11-05" → "Thu, 5 November 2026". */
export function formatFullDate(date: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "17:05" → "5:05 pm". */
export function formatClock(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

const MAX_OVERNIGHT_MS = 12 * 60 * 60 * 1000;

/**
 * Start and end instants for one event date. An end at or before the start means
 * the next morning (garba nights, hackathons), but only up to 12 hours long:
 * 5 pm to 4 pm is a typing mistake, not a 23-hour event. Null when invalid.
 */
export function eventTimes(date: string, start: string, end: string) {
  const startsAt = istToIso(date, start);
  const sameDay = istToIso(date, end);
  if (!startsAt || !sameDay) return null;
  if (sameDay > startsAt) return { startsAt, endsAt: sameDay, overnight: false };
  const endsAt = istToIso(addDays(date, 1), end)!;
  if (Date.parse(endsAt) - Date.parse(startsAt) > MAX_OVERNIGHT_MS) return null;
  return { startsAt, endsAt, overnight: true };
}
