import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Answers, QuestionInput, RegistrationRow } from './platform.types';
import { invalidate, unwrap, usePrivateQuery } from './private-query';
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

// The RPC returns at most 200 rows a call.
const ROSTER_BATCH = 200;

/** Every page of the roster, so filters, counts and the CSV never stop at the first one. */
export function useAllEventRegistrations(eventId: string, enabled = true) {
  return usePrivateQuery(['event-registrations', eventId, 'all'], async () => {
    // A sign-up or cancellation between calls shifts the pages, which can repeat or skip
    // a person. Then the total moves or a row repeats, so the load starts again.
    for (let attempt = 1; ; attempt += 1) {
      const rows: RegistrationRow[] = [];
      let total: number | undefined;
      let moved = false;
      for (;;) {
        const batch = await unwrap(supabase.rpc('event_registrations', {
          p_event_id: eventId, p_limit: ROSTER_BATCH, p_offset: rows.length,
        }));
        rows.push(...batch);
        if (batch.length) {
          if (total !== undefined && batch[0].total !== total) moved = true;
          total = batch[0].total;
        }
        if (!batch.length || rows.length >= batch[0].total) break;
      }
      const unique = [...new Map(rows.map((row) => [row.user_id, row])).values()];
      if (!moved && unique.length === rows.length) return unique;
      if (attempt === 3) return unique;
    }
  }, !!eventId && enabled);
}

/** Logged by the database, so downloads must only run on an explicit action. */
export function useExportEventRegistrations(eventId: string) {
  return useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: () => unwrap(supabase.rpc('export_event_registrations', { p_event_id: eventId })),
  });
}
