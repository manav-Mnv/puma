import { useQuery } from '@tanstack/react-query';

import { useMyCertificates } from '@/lib/api/certificates';
import { useSession } from '@/lib/api/session';
import { useMyTickets } from '@/lib/api/tickets';
import { istToday, toIstParts } from '@/lib/datetime';
import { supabase } from '@/lib/supabase';

type Won = { title: string; date: string };
export type BadgeMonth = { key: string; titles: string[] };

/** Newest month first. This month is always there, even before its first badge. */
export function byMonth(won: Won[], today: string): BadgeMonth[] {
  const months = new Map<string, string[]>([[today.slice(0, 7), []]]);
  for (const { title, date } of won) {
    const key = date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), title]);
  }
  return [...months].map(([key, titles]) => ({ key, titles })).sort((a, b) => b.key.localeCompare(a.key));
}

/**
 * Badges I have won: one per event I attended. A certificate proves a finished event;
 * a checked-in ticket covers today's, before its certificates are out.
 */
export function useMyBadges() {
  const certificates = useMyCertificates();
  const tickets = useMyTickets();
  const today = istToday();
  // A badge belongs to the month the event started in, in India.
  const won: Won[] = (certificates.data ?? [])
    .map((c) => ({ title: c.snapshot.event_title, date: toIstParts(c.snapshot.event_starts_at).date }))
    .reverse();
  for (const { checkedInAt, event } of tickets.data?.tickets ?? []) {
    if (!checkedInAt || !event.title) continue;
    const date = event.starts_at ? toIstParts(event.starts_at).date : today;
    // Same title and day is the same event; a weekly one keeps a badge for each week.
    if (!won.some((w) => w.title === event.title && w.date === date)) won.push({ title: event.title, date });
  }
  return {
    titles: won.map((w) => w.title),
    months: byMonth(won, today),
    isPending: certificates.isPending || tickets.isPending,
    // Only with nothing to show: a failed refresh keeps the badges already here.
    error: (certificates.data ? null : certificates.error) ?? (tickets.data ? null : tickets.error) ?? null,
  };
}

/** My points: the database awards them when an event I attended is marked finished. */
export function useMyPoints() {
  const { session } = useSession();
  return useQuery({
    queryKey: ['points', session?.user.id],
    enabled: !!session,
    queryFn: async () => {
      // One row an event, so one person stays far below the 1,000 rows a request can return.
      const { data, error } = await supabase.from('point_awards').select('points').eq('user_id', session!.user.id);
      if (error) throw error;
      return data.reduce((sum, row) => sum + row.points, 0);
    },
  });
}
