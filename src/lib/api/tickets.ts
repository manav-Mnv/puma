import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { FeedEvent } from '@/lib/api/events';
import type { EventDay } from '@/lib/api/platform.types';
import { invalidate, unwrap, usePrivateQuery } from '@/lib/api/private-query';
import { useSession } from '@/lib/api/session';
import { supabase } from '@/lib/supabase';

export type Ticket = {
  registrationId: string;
  ticketCode: string;
  status: 'registered' | 'waiting';
  checkedInAt: string | null;
  /** The event's days, and whether this person was checked in on each. */
  days: (Pick<EventDay, 'id' | 'day_no' | 'label' | 'starts_at' | 'ends_at'> & { came?: boolean })[];
  /** The day list or the marks could not be read, so the card claims neither. */
  daysFailed: boolean;
  event: FeedEvent;
};

export type { ScanResult } from '@/lib/api/platform.types';

/** QR payload. The prefix lets the scanner ignore unrelated QR codes. */
export function ticketQrValue(ticketCode: string) {
  return `edge:ticket:${ticketCode}`;
}

export async function fetchTickets(userId: string): Promise<Ticket[]> {
  const { data: registrations, error } = await supabase
    .from('registrations')
    .select('id, event_id, ticket_code, status')
    .eq('user_id', userId)
    .in('status', ['registered', 'waiting']);
  if (error) throw error;
  if (!registrations.length) return [];

  const ids = registrations.map((r) => r.id);
  const eventIds = registrations.map((r) => r.event_id);
  const [events, attendance] = await Promise.all([
    supabase.from('event_feed').select('*').in('id', eventIds),
    supabase.from('attendance').select('id, registration_id, checked_in_at').in('registration_id', ids),
  ]);
  if (events.error) throw events.error;
  if (attendance.error) throw attendance.error;

  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  const upcoming = events.data.filter((e) => e.ends_at && new Date(e.ends_at).getTime() > cutoff).map((e) => e.id!);
  const shown = new Set(registrations.filter((r) => upcoming.includes(r.event_id)).map((r) => r.id));
  const attendanceIds = attendance.data.filter((a) => shown.has(a.registration_id)).map((a) => a.id);
  const [days, came] = await Promise.all([
    upcoming.length
      ? supabase.from('event_days').select('id, event_id, day_no, label, starts_at, ends_at').in('event_id', upcoming).order('day_no')
      : { data: [], error: null },
    attendanceIds.length
      ? supabase.from('attendance_days').select('attendance_id, event_day_id').in('attendance_id', attendanceIds)
      : { data: [], error: null },
  ]);
  // The door needs the QR code more than the day list, so these two never fail the ticket.
  const daysFailed = !!(days.error || came.error);

  return registrations
    .map((r) => ({
      registrationId: r.id,
      ticketCode: r.ticket_code,
      status: r.status === 'waiting' ? ('waiting' as const) : ('registered' as const),
      checkedInAt: attendance.data.find((a) => a.registration_id === r.id)?.checked_in_at ?? null,
      daysFailed,
      days: (days.data ?? [])
        .filter((d) => d.event_id === r.event_id)
        .map((d) => ({
          ...d,
          // Unknown, not "no", when the marks could not be read.
          came: came.data?.some(
            (c) => c.event_day_id === d.id && attendance.data.some((a) => a.id === c.attendance_id && a.registration_id === r.id),
          ),
        })),
      event: events.data.find((e) => e.id === r.event_id)!,
    }))
    .filter((t) => t.event?.ends_at && new Date(t.event.ends_at).getTime() > cutoff)
    .sort((a, b) => a.event.starts_at!.localeCompare(b.event.starts_at!));
}

/**
 * My upcoming tickets. Kept strictly in-memory in React Query (no plaintext AsyncStorage PII)
 * so loaded tickets stay visible if network drops during an active session (#94).
 */
export function useMyTickets() {
  const { session } = useSession();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['tickets', userId],
    enabled: !!userId,
    queryFn: async () => {
      try {
        const tickets = await fetchTickets(userId!);
        return { tickets, offline: false };
      } catch (error) {
        if (error instanceof Error && /not_authenticated|jwt|permission|denied|unauthorized/i.test(error.message)) {
          throw error;
        }
        const cached = queryClient.getQueryData<{ tickets: Ticket[]; offline: boolean }>(['tickets', userId]);
        if (cached) return { tickets: cached.tickets, offline: true };
        throw error;
      }
    },
  });
}

export function useIsEventOrganizer(eventId: string | undefined) {
  const { session } = useSession();
  return useQuery({
    queryKey: ['organizer', eventId, session?.user.id],
    enabled: !!eventId && !!session,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('is_event_organizer', { p_event_id: eventId! });
      if (error) throw error;
      return data;
    },
  });
}

export function useCanCheckIn(eventId: string | undefined) {
  const { session } = useSession();
  return useQuery({
    queryKey: ['can-check-in', eventId, session?.user.id],
    enabled: !!eventId && !!session,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('can_check_in', { p_event_id: eventId! });
      if (error) throw error;
      return data;
    },
  });
}

export type EventHelper = {
  user_id: string;
  full_name: string | null;
  id_ending: string | null;
  added_at: string;
};

export function useEventHelpers(eventId: string | undefined, enabled: boolean) {
  return usePrivateQuery(['event-helpers', eventId], () =>
    unwrap(supabase.rpc('event_helpers_list', { p_event_id: eventId! })), !!eventId && enabled);
}

export function useAddEventHelper(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (studentId: string) => {
      const { data, error } = await supabase.rpc('add_event_helper', {
        p_event_id: eventId,
        p_student_id: studentId,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: () => invalidate(queryClient, ['event-helpers', eventId], ['event-team', eventId],
      ['my-roles'], ['can-check-in', eventId], ['change-log']),
  });
}

export function useRemoveEventHelper(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('remove_event_helper', {
        p_event_id: eventId,
        p_user_id: userId,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => invalidate(queryClient, ['event-helpers', eventId], ['event-team', eventId],
      ['my-roles'], ['organizer', eventId], ['can-check-in', eventId], ['can-see-registrations', eventId], ['change-log']),
  });
}

export function useCheckedInCount(eventId: string) {
  return useQuery({
    queryKey: ['checked-in', eventId],
    // Several people scan at once, and the projector only watches: keep it live.
    refetchInterval: 5_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('event_checked_in_count', { p_event_id: eventId });
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

function useRefreshAttendance() {
  const queryClient = useQueryClient();
  return (eventId: string) => {
    // A scan has committed. The next ticket must not wait for the roster or projector.
    void invalidate(queryClient, ['checked-in', eventId], ['checked-in-registration'],
      ['day-counts', eventId], ['certificate-list', eventId], ['event-registrations', eventId], ['tickets']);
  };
}

export function useCheckIn(eventId: string) {
  const refresh = useRefreshAttendance();
  return useMutation({
    mutationFn: (ticketCode: string) =>
      unwrap(supabase.rpc('check_in_by_ticket', {
        p_event_id: eventId,
        p_ticket_code: ticketCode,
      })),
    onSuccess: () => refresh(eventId),
  });
}

/** Mode B: the code behind the big-screen QR (organizer only). */
export function useCheckinCode(eventId: string) {
  const queryClient = useQueryClient();
  const { session } = useSession();
  // Codes belong to 20s server slots and must never be shared between accounts.
  const query = usePrivateQuery(['checkin-code', eventId], () =>
    unwrap(supabase.rpc('get_checkin_code', { p_event_id: eventId })), !!eventId, 20_000);
  const rotate = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('get_checkin_code', { p_event_id: eventId, p_rotate: true });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (code) => queryClient.setQueryData(['checkin-code', eventId, session?.user.id], code),
  });
  return { query, rotate };
}

export function useSelfCheckIn() {
  const refresh = useRefreshAttendance();
  return useMutation({
    mutationFn: ({ eventId, code }: { eventId: string; code: string }) =>
      unwrap(supabase.rpc('self_check_in', { p_event_id: eventId, p_code: code })),
    onSuccess: (_, { eventId }) => refresh(eventId),
  });
}
