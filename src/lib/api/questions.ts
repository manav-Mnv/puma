import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Answers, QuestionInput } from './platform.types';
import { allRows, invalidate, unwrap, usePrivateQuery } from './private-query';
import { useSession } from './session';

import { supabase } from '@/lib/supabase';

export type { Answers, EventQuestion, QuestionInput, QuestionKind, RegistrationRow } from './platform.types';

export function useEventQuestions(eventId: string) {
  const { session } = useSession();
  return useQuery({
    queryKey: ['event-questions', eventId, session?.user.id],
    enabled: !!eventId,
    queryFn: () => unwrap(supabase.from('event_questions').select('*').eq('event_id', eventId).order('position')),
  });
}

export function useSetEventQuestions(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (questions: QuestionInput[]) =>
      unwrap(supabase.rpc('set_event_questions', { p_event_id: eventId, p_questions: questions })),
    onSuccess: () => invalidate(client, ['event-questions', eventId], ['pending-questions'], ['review-event', eventId]),
  });
}

export function useSetEventOptions(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ guestsAllowed, lateRegistration }: { guestsAllowed?: boolean; lateRegistration?: boolean }) =>
      unwrap(supabase.rpc('set_event_options', {
        p_event_id: eventId, p_guests_allowed: guestsAllowed, p_late_registration: lateRegistration,
      })),
    onSuccess: () => invalidate(client, ['event', eventId], ['events'], ['my-events'], ['review-event', eventId]),
  });
}

export function useMyPendingQuestions(eventId?: string) {
  const scopedId = eventId || undefined;
  return usePrivateQuery(
    ['pending-questions', scopedId],
    () => unwrap(supabase.rpc('my_pending_questions', { p_event_id: scopedId })),
    eventId === undefined || eventId.length > 0,
  );
}

export function useAnswerEventQuestions(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (answers: Answers) =>
      unwrap(supabase.rpc('answer_event_questions', { p_event_id: eventId, p_answers: answers })),
    onSuccess: () => invalidate(client, ['pending-questions'], ['event-registrations', eventId]),
  });
}

type RosterPage = { search?: string; limit?: number; offset?: number; enabled?: boolean };

// The full roster contains contacts and answers. can_see_registrations also includes
// coordinators, who may only use the limited event_roster, not this RPC.
export function useEventRegistrations(eventId: string, page: RosterPage = {}) {
  const { search, limit = 50, offset = 0, enabled = true } = page;
  const term = search?.trim() || undefined;
  return usePrivateQuery(['event-registrations', eventId, term, limit, offset], () =>
    unwrap(supabase.rpc('event_registrations', {
      p_event_id: eventId, p_search: term, p_limit: limit, p_offset: offset,
    })), !!eventId && enabled);
}

/** Logged by the database, so downloads must only run on an explicit action. */
export function useExportEventRegistrations(eventId: string) {
  return useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: async () => {
      // Every row carries `total`. A file that does not hold that many people is never saved.
      const rows = await allRows(
        (from, to) => supabase.rpc('export_event_registrations', { p_event_id: eventId }).range(from, to),
        (all, last) => all.length < last[0].total,
      );
      if (rows.length && new Set(rows.map((r) => r.user_id)).size !== rows[rows.length - 1].total) {
        throw new Error('export_incomplete');
      }
      return rows;
    },
  });
}
