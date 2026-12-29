import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { FeedEvent } from '@/lib/api/events';
import { useSession } from '@/lib/api/session';
import { supabase } from '@/lib/supabase';

export type Ticket = {
  registrationId: string;
  ticketCode: string;
  status: 'registered' | 'waiting';
  checkedInAt: string | null;
  event: FeedEvent;
};

export type ScanResult = {
  status: 'ok' | 'already';
  full_name: string | null;
  student_id: string | null;
  verification_status: 'verified' | 'unverified';
  avatar_url: string | null;
};

/** QR payload. The prefix lets the scanner ignore unrelated QR codes. */
export function ticketQrValue(ticketCode: string) {
  return `edge:ticket:${ticketCode}`;
}

async function fetchTickets(): Promise<Ticket[]> {
  const { data: registrations, error } = await supabase
    .from('registrations')
    .select('id, event_id, ticket_code, status')
    .in('status', ['registered', 'waiting']);
  if (error) throw error;
  if (!registrations.length) return [];

  const ids = registrations.map((r) => r.id);
  const eventIds = registrations.map((r) => r.event_id);
  const [events, attendance] = await Promise.all([
    supabase.from('event_feed').select('*').in('id', eventIds),
    supabase.from('attendance').select('registration_id, checked_in_at').in('registration_id', ids),
  ]);
  if (events.error) throw events.error;
  if (attendance.error) throw attendance.error;

  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return registrations
    .map((r) => ({
      registrationId: r.id,
      ticketCode: r.ticket_code,
      status: r.status === 'waiting' ? ('waiting' as const) : ('registered' as const),
      checkedInAt: attendance.data.find((a) => a.registration_id === r.id)?.checked_in_at ?? null,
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
        const tickets = await fetchTickets();
        return { tickets, offline: false };
      } catch (error) {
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
  return useQuery({
    queryKey: ['event-helpers', eventId],
    enabled: !!eventId && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('event_helpers_list', { p_event_id: eventId! });
      if (error) throw new Error(error.message);
      return (data ?? []) as EventHelper[];
    },
  });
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['event-helpers', eventId] }),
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['event-helpers', eventId] }),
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

export function useCheckIn(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ticketCode: string) => {
      const { data, error } = await supabase.rpc('check_in_by_ticket', {
        p_event_id: eventId,
        p_ticket_code: ticketCode,
      });
      if (error) throw new Error(error.message);
      return data as unknown as ScanResult;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checked-in', eventId] });
      queryClient.invalidateQueries({ queryKey: ['checked-in-registration'] });
    },
  });
}

/** Mode B: the code behind the big-screen QR (organizer only). */
export function useCheckinCode(eventId: string) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['checkin-code', eventId],
    // Codes belong to 20s server slots: refresh automatically while the projector is open.
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_checkin_code', { p_event_id: eventId });
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const rotate = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('get_checkin_code', { p_event_id: eventId, p_rotate: true });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (code) => queryClient.setQueryData(['checkin-code', eventId], code),
  });
  return { query, rotate };
}

export function useSelfCheckIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ eventId, code }: { eventId: string; code: string }) => {
      const { data, error } = await supabase.rpc('self_check_in', { p_event_id: eventId, p_code: code });
      if (error) throw new Error(error.message);
      return data as unknown as { status: 'ok' | 'already'; event_title: string };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      queryClient.invalidateQueries({ queryKey: ['checked-in-registration'] });
    },
  });
}
