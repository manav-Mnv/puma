// How the staff pages write when an event is.
import type { EventDay } from '@/lib/api/days';
import type { FeedEvent } from '@/lib/api/events';
import { formatClock, formatEventDate, formatEventTimeRange, toIstParts } from '@/lib/datetime';
import { strings } from '@/lib/strings';

type Times = Pick<FeedEvent, 'starts_at' | 'ends_at'>;

/** "Thu, 31 Dec to Sat, 2 Jan" or "Fri, 1 Jan, 1:30 pm", in IST. */
export function whenOf(e: Times) {
  const from = toIstParts(e.starts_at!);
  const until = toIstParts(e.ends_at!);
  const t = strings.office.events;
  // An event that only runs past midnight is still one evening.
  const days = from.date !== until.date && Date.parse(e.ends_at!) - Date.parse(e.starts_at!) > 24 * 3600_000;
  return days
    ? t.toDate(formatEventDate(e.starts_at!), formatEventDate(e.ends_at!))
    : t.at(formatEventDate(e.starts_at!), formatClock(from.time));
}

/** Every day with its times; the short form until the days arrive. */
export function whenAll(e: Times, days: EventDay[] | undefined) {
  if (!days?.length) return whenOf(e);
  const when = (d: { starts_at: string; ends_at: string }) =>
    `${formatEventDate(d.starts_at)}, ${formatEventTimeRange(d.starts_at, d.ends_at)}`;
  if (days.length === 1) return when(days[0]);
  return days.map((d) => strings.office.event.dayLine(d.day_no, d.label, when(d))).join('\n');
}
