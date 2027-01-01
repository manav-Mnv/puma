import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { CertificateDecision, DayInput } from './platform.types';
import { allRows, invalidate, unwrap, usePrivateQuery } from './private-query';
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
    onSuccess: () => invalidate(client, ['event-days', eventId], ['event-agenda', eventId], ['day-counts', eventId], ['certificate-list', eventId],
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
  // Ordered by name and user ID in the database, so the pages line up.
  return usePrivateQuery(['certificate-list', eventId], () =>
    allRows(
      (from, to) => supabase.rpc('certificate_list', { p_event_id: eventId }).range(from, to),
      (_, last) => last.length === 1000,
    ), !!eventId && enabled);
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
