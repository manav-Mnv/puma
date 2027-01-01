import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Database } from '@/lib/api/database.types';
import type { Answers, DraftInput } from '@/lib/api/platform.types';
import { allRows, invalidate, unwrap, usePrivateQuery } from '@/lib/api/private-query';
import { useMyProfile } from '@/lib/api/profile';
import { useSession } from '@/lib/api/session';
import { shareCsv, toCsv } from '@/lib/csv';
import { supabase } from '@/lib/supabase';

export type FeedEvent = Database['public']['Views']['event_feed']['Row'];
export type Registration = Database['public']['Tables']['registrations']['Row'];

export type CreateEventInput = {
  title: string;
  description: string;
  venue: string;
  starts_at: string;
  ends_at: string;
  club_id?: string;
  seat_limit?: number | null;
};

const EVENT_CREATOR_ROLES = ['faculty', 'ad', 'admin', 'super_admin'] as const;

/** Upcoming and ongoing published events, soonest first, optionally filtered by text. */
export function useEvents(search: string, limit = 50) {
  const term = search.trim();
  return useQuery({
    queryKey: ['events', term, limit],
    // The list and its filters stay on screen while the next search loads.
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase
        .from('event_feed')
        .select('*')
        .eq('status', 'published')
        .gte('ends_at', new Date().toISOString())
        .order('starts_at')
        .limit(limit);
      if (term) {
        const like = `%${term.replace(/[%_,()]/g, ' ')}%`;
        query = query.or(`title.ilike.${like},venue.ilike.${like},organizer_name.ilike.${like}`);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
}

export function useEvent(id: string | undefined) {
  const { session } = useSession();
  return useQuery({
    // A signed-in organizer can also see drafts in the feed.
    queryKey: ['event', id, session?.user.id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('event_feed').select('*').eq('id', id!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useMyRegistration(eventId: string | undefined) {
  const { session } = useSession();
  return useQuery({
    queryKey: ['registration', eventId, session?.user.id],
    enabled: !!eventId && !!session,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('registrations')
        .select('*')
        .eq('event_id', eventId!)
        .eq('user_id', session!.user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useWaitingPosition(eventId: string | undefined, enabled: boolean) {
  const { session } = useSession();
  return useQuery({
    queryKey: ['waiting-position', eventId, session?.user.id],
    enabled: !!eventId && !!session && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('waiting_position', { p_event_id: eventId! });
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

export function useIsCheckedIn(registrationId: string | undefined) {
  return useQuery({
    queryKey: ['checked-in-registration', registrationId],
    enabled: !!registrationId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('attendance')
        .select('id')
        .eq('registration_id', registrationId!)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
}

function useInvalidateEvent() {
  const queryClient = useQueryClient();
  return (registration: Registration) => {
    queryClient.setQueryData(['registration', registration.event_id, registration.user_id], registration);
    queryClient.invalidateQueries({ queryKey: ['waiting-position', registration.event_id] });
    queryClient.invalidateQueries({ queryKey: ['pending-questions'] });
    queryClient.invalidateQueries({ queryKey: ['event-registrations', registration.event_id] });
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
    queryClient.invalidateQueries({ queryKey: ['event', registration.event_id] });
    queryClient.invalidateQueries({ queryKey: ['events'] });
    // Phone numbers on the event page are only for registered people.
    queryClient.invalidateQueries({ queryKey: ['event-public-team', registration.event_id] });
    queryClient.invalidateQueries({ queryKey: ['event-contact-phone', registration.event_id] });
  };
}

export function useRegister() {
  const onSuccess = useInvalidateEvent();
  return useMutation({
    mutationFn: (input: string | { eventId: string; answers?: Answers }) => {
      const eventId = typeof input === 'string' ? input : input.eventId;
      const answers = typeof input === 'string' ? {} : (input.answers ?? {});
      return unwrap(supabase.rpc('register_with_answers', { p_event_id: eventId, p_answers: answers }));
    },
    onSuccess,
  });
}

export function useRegisterWithAnswers() {
  const onSuccess = useInvalidateEvent();
  return useMutation({
    mutationFn: ({ eventId, answers = {} }: { eventId: string; answers?: Answers }) =>
      unwrap(supabase.rpc('register_with_answers', { p_event_id: eventId, p_answers: answers })),
    onSuccess,
  });
}

export function useCancelRegistration() {
  const onSuccess = useInvalidateEvent();
  return useMutation({
    mutationFn: async (eventId: string) => {
      const { data, error } = await supabase.rpc('cancel_registration', { p_event_id: eventId });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess,
  });
}

export function useCanCreateEvents() {
  const role = useMyProfile().data?.role;
  return !!role && (EVENT_CREATOR_ROLES as readonly string[]).includes(role);
}

export function useCreateEventDraft() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: DraftInput) => unwrap(supabase.rpc('create_event_draft', { p: input })),
    onSuccess: ({ id }) => invalidate(client, ['my-events'], ['event', id], ['my-roles']),
  });
}

export function useSubmitEvent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (eventId: string) => unwrap(supabase.rpc('submit_event', { p_event_id: eventId })),
    onSuccess: ({ id }) => invalidate(client,
      ['my-events'], ['events'], ['department-events'], ['event', id], ['review-queue'], ['review-event', id]),
  });
}

export function useReviewEvent(eventId: string, enabled = true) {
  return usePrivateQuery(['review-event', eventId], () =>
    unwrap(supabase.rpc('review_event', { p_event_id: eventId })), !!eventId && enabled);
}

export function useUpdateEvent(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateEventInput) => {
      const { data, error } = await supabase.rpc('update_event', { p_event_id: eventId, p: input });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['event', eventId] });
      queryClient.invalidateQueries({ queryKey: ['event-days', eventId] });
      queryClient.invalidateQueries({ queryKey: ['day-counts', eventId] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['my-events'] });
      queryClient.invalidateQueries({ queryKey: ['review-queue'] });
    },
  });
}

export function useCancelEvent(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('cancel_event', { p_event_id: eventId });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-roles'] });
      queryClient.invalidateQueries({ queryKey: ['can-check-in', eventId] });
      queryClient.invalidateQueries({ queryKey: ['event', eventId] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['my-events'] });
      queryClient.invalidateQueries({ queryKey: ['review-queue'] });
    },
  });
}

const wholeRoster = (eventId: string) =>
  allRows(
    (from, to) => supabase.rpc('event_roster', { p_event_id: eventId }).range(from, to),
    (_, last) => last.length === 1000,
  );

/** The limited list (names, numbers, arrival) that coordinators may also read. */
export function useEventRoster(eventId: string, enabled = true) {
  return usePrivateQuery(['event-roster', eventId], () => wholeRoster(eventId), !!eventId && enabled);
}

/** HOD attendance sheet: fetch the roster and download/share it as CSV. */
export function useDownloadRoster(eventId: string) {
  return useMutation({
    mutationFn: async () => {
      const data = await wholeRoster(eventId);
      if (!data.length) throw new Error('roster_empty');
      await shareCsv(`edge-attendance-${eventId.slice(0, 8)}.csv`, toCsv(data));
    },
  });
}
