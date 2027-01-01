// What the events list needs besides the events: where each one belongs, and how many days it has.
import { useQuery } from '@tanstack/react-query';

import { allRows, unwrap } from './private-query';

import { supabase } from '@/lib/supabase';

export type Places = {
  institutes: { id: number; name: string }[];
  departments: { id: number; name: string; institute_id: number | null }[];
  clubs: { id: string; name: string; department_id: number | null; institute_id: number | null }[];
};

export function usePlaces() {
  return useQuery({
    queryKey: ['places'],
    queryFn: async (): Promise<Places> => {
      const [institutes, departments, clubs] = await Promise.all([
        unwrap(supabase.from('institutes').select('id, name').order('name')),
        unwrap(supabase.from('departments').select('id, name, institute_id').order('name')),
        unwrap(supabase.from('clubs').select('id, name, department_id, institute_id').eq('status', 'approved').order('name')),
      ]);
      return { institutes, departments, clubs };
    },
  });
}

export type DayCounts = Record<string, { count: number; lastStartsAt: string }>;

/** Only events with more than one day appear in the answer. */
export function useDayCounts(eventIds: string[]) {
  return useQuery({
    queryKey: ['events', 'days', eventIds],
    enabled: !!eventIds.length,
    queryFn: async (): Promise<DayCounts> => {
      // 100 at a time: the IDs travel in the web address, which has a length limit.
      const groups = Array.from({ length: Math.ceil(eventIds.length / 100) }, (_, i) => eventIds.slice(i * 100, i * 100 + 100));
      const rows = (
        await Promise.all(
          groups.map((ids) =>
            allRows(
              (from, to) =>
                supabase.from('event_days').select('event_id, day_no, starts_at').in('event_id', ids).gt('day_no', 1).order('id').range(from, to),
              (_, last) => last.length === 1000,
            ),
          ),
        )
      ).flat();
      const counts: DayCounts = {};
      for (const day of rows) {
        const known = counts[day.event_id] ?? { count: 1, lastStartsAt: day.starts_at };
        counts[day.event_id] = {
          count: known.count + 1,
          lastStartsAt: day.starts_at > known.lastStartsAt ? day.starts_at : known.lastStartsAt,
        };
      }
      return counts;
    },
  });
}
