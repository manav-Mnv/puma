import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { CertificateDecision, DayInput } from './platform.types';
import { invalidate, unwrap, usePrivateQuery } from './private-query';
import { useSession } from './session';

import { supabase } from '@/lib/supabase';

export type { CertificateDecision, DayInput, EventDay } from './platform.types';

export function useEventDays(eventId: string) {
  const { session } = useSession();
  return useQuery({
    queryKey: ['event-days', eventId, session?.user.id],
    enabled: !!eventId,
    queryFn: () => unwrap(supabase.from('event_days').select('*').eq('event_id', eventId).order('day_no')),
  });
}

export function useSetEventDays(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (days: DayInput[]) => unwrap(supabase.rpc('set_event_days', { p_event_id: eventId, p_days: days })),
    onSuccess: () => invalidate(client, ['event-days', eventId], ['day-counts', eventId], ['certificate-list', eventId],
      ['event', eventId], ['my-events'], ['events'], ['department-events'], ['review-queue'], ['review-event', eventId], ['tickets']),
  });
}

export function useEventDayCounts(eventId: string, enabled = true) {
  return usePrivateQuery(['day-counts', eventId], () =>
    unwrap(supabase.rpc('event_day_counts', { p_event_id: eventId })), !!eventId && enabled, 5_000);
}

export function useSetCertificateRule(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (minDays: number) =>
      unwrap(supabase.rpc('set_certificate_rule', { p_event_id: eventId, p_min_days: minDays })),
    onSuccess: () => invalidate(client, ['certificate-list', eventId], ['event', eventId], ['review-event', eventId]),
  });
}

export function useCertificateList(eventId: string, enabled = true) {
  return usePrivateQuery(['certificate-list', eventId], () =>
    unwrap(supabase.rpc('certificate_list', { p_event_id: eventId })), !!eventId && enabled);
}

export function useSetCertificateDecision(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, decision, reason }: { userId: string; decision: CertificateDecision; reason?: string }) =>
      unwrap(supabase.rpc('set_certificate_decision', {
        p_event_id: eventId, p_user_id: userId, p_decision: decision, p_reason: reason,
      })),
    onSuccess: () => invalidate(client, ['certificate-list', eventId], ['certificates'], ['change-log']),
  });
}

export type MyActivityEvent = {
  id: string;
  title: string;
  starts_at: string | null;
  venue: string;
  status: 'registered' | 'attended' | 'partial' | 'waiting';
  daysAttended: number;
  totalDays: number;
};

/** Own event registrations paired with real event_days and attendance_days counts. */
export function useMyActivityEvents() {
  const { session } = useSession();
  const userId = session?.user.id;
  return usePrivateQuery(
    ['my-activity-events'],
    async (): Promise<MyActivityEvent[]> => {
      const { data: regs, error } = await supabase
        .from('registrations')
        .select('id, event_id, status, created_at')
        .eq('user_id', userId!)
        .in('status', ['registered', 'waiting'])
        .order('created_at', { ascending: false });
      if (error) throw error;
      if (!regs.length) return [];

      const eventIds = Array.from(new Set(regs.map((r) => r.event_id)));
      const regIds = regs.map((r) => r.id);
      const [events, days, attendance] = await Promise.all([
        supabase.from('event_feed').select('id, title, starts_at, venue, status').in('id', eventIds),
        supabase.from('event_days').select('id, event_id, day_no').in('event_id', eventIds),
        supabase.from('attendance').select('id, registration_id').in('registration_id', regIds),
      ]);
      if (events.error) throw events.error;
      if (days.error) throw days.error;
      if (attendance.error) throw attendance.error;

      const attIds = attendance.data.map((a) => a.id);
      const attDays = attIds.length
        ? await supabase.from('attendance_days').select('attendance_id, event_day_id').in('attendance_id', attIds)
        : { data: [] as { attendance_id: string; event_day_id: number }[], error: null };
      if (attDays.error) throw attDays.error;

      return regs.map((r) => {
        const ev = events.data.find((e) => e.id === r.event_id);
        const evDays = days.data.filter((d) => d.event_id === r.event_id);
        const totalDays = Math.max(1, evDays.length);
        const att = attendance.data.find((a) => a.registration_id === r.id);
        const checkedDayCount = att
          ? attDays.data.filter((ad) => ad.attendance_id === att.id).length
          : 0;
        const daysAttended = att ? Math.max(1, checkedDayCount) : 0;
        const status: MyActivityEvent['status'] =
          r.status === 'waiting'
            ? 'waiting'
            : daysAttended === 0
              ? 'registered'
              : daysAttended >= totalDays
                ? 'attended'
                : 'partial';
        return {
          id: r.event_id,
          title: ev?.title ?? r.event_id,
          starts_at: ev?.starts_at ?? r.created_at,
          venue: ev?.venue ?? '',
          status,
          daysAttended,
          totalDays,
        };
      });
    },
    !!userId,
  );
}
