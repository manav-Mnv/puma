// The rules of the new-event form, kept apart from the screen so they can be tested.
import type { DayInput, QuestionInput } from '@/lib/api/platform.types';
import { eventTimes, toIstParts } from '@/lib/datetime';

export type DayDraft = {
  date: string;
  start: string;
  end: string;
  label?: string | null;
  /** The stored times of a day that already exists. */
  saved?: { starts_at: string; ends_at: string };
};

export type DayProblem = 'date' | 'time' | 'twice' | 'order' | 'past';

export function dayFromRow(row: { starts_at: string; ends_at: string; label?: string | null }): DayDraft {
  const start = toIstParts(row.starts_at);
  return {
    date: start.date,
    start: start.time,
    end: toIstParts(row.ends_at).time,
    label: row.label,
    saved: { starts_at: row.starts_at, ends_at: row.ends_at },
  };
}

/** The day as the server takes it, or null while it is incomplete. */
export function dayInput(day: DayDraft): DayInput | null {
  const label = day.label ? { label: day.label } : {};
  // An untouched day keeps its exact stored times, so it does not count as a change.
  if (day.saved) {
    const was = dayFromRow(day.saved);
    if (was.date === day.date && was.start === day.start && was.end === day.end) return { ...day.saved, ...label };
  }
  if (!day.date || !day.start || !day.end) return null;
  const times = eventTimes(day.date, day.start, day.end);
  return times ? { starts_at: times.startsAt, ends_at: times.endsAt, ...label } : null;
}

export function dayProblems(days: DayDraft[], now = Date.now()): DayProblem[] {
  if (days.some((d) => !d.date)) return ['date'];
  const inputs = days.map(dayInput);
  if (inputs.some((d) => !d)) return ['time'];
  if (new Set(days.map((d) => d.date)).size !== days.length) return ['twice'];
  const all = inputs as DayInput[];
  if (all.some((d, i) => i > 0 && (days[i].date < days[i - 1].date || Date.parse(d.starts_at) < Date.parse(all[i - 1].ends_at))))
    return ['order'];
  const movedToPast = all.some((d, i) => d.starts_at !== days[i].saved?.starts_at && Date.parse(d.starts_at) < now);
  return movedToPast ? ['past'] : [];
}

/** Empty means no limit (null). Anything that is not a whole number above 0 is undefined. */
export function parseSeats(text: string): number | null | undefined {
  const value = text.trim();
  if (!value) return null;
  return /^\d{1,6}$/.test(value) && Number(value) > 0 ? Number(value) : undefined;
}

/** The server's own-area rule: no approval for your own event in an area you are the admin of. */
export function goesLiveAtOnce(event: {
  clubId?: string | null;
  mine: boolean;
  departmentId?: number | null;
  instituteId?: number | null;
  adminDepartments: number[];
  adminInstitutes: number[];
}) {
  if (event.clubId || !event.mine) return false;
  return (
    (event.departmentId != null && event.adminDepartments.includes(event.departmentId)) ||
    (event.instituteId != null && event.adminInstitutes.includes(event.instituteId))
  );
}

export function cleanQuestion(q: QuestionInput): QuestionInput {
  return {
    id: q.id,
    kind: q.kind,
    label: q.label.trim(),
    ...(q.help ? { help: q.help } : {}),
    ...(q.options ? { options: q.options } : {}),
    required: q.required,
  };
}
