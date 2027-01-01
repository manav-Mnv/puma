// What an event page says about itself beyond the basics (T63): speakers, agenda, questions
// and answers, the contact and who is running it. The database decides who may see each part.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AgendaInput, ContactInput, EventContact, FaqInput, SpeakerInput } from './platform.types';
import { invalidate, unwrap, usePrivateQuery } from './private-query';
import { useSession } from './session';

import { supabase } from '@/lib/supabase';

export type {
  AgendaInput,
  ContactInput,
  EventAgendaItem,
  EventContact,
  EventFaq,
  EventSpeaker,
  FaqInput,
  PublicTeamMember,
  SpeakerInput,
} from './platform.types';

export function useSpeakers(eventId: string) {
  const user = useSession().session?.user.id;
  return useQuery({
    queryKey: ['event-speakers', eventId, user],
    enabled: !!eventId,
    queryFn: () =>
      unwrap(supabase.from('event_speakers').select('*').eq('event_id', eventId).order('position')),
  });
}

export function useFaqs(eventId: string) {
  const user = useSession().session?.user.id;
  return useQuery({
    queryKey: ['event-faqs', eventId, user],
    enabled: !!eventId,
    queryFn: () => unwrap(supabase.from('event_faqs').select('*').eq('event_id', eventId).order('position')),
  });
}

export function useContact(eventId: string) {
  const user = useSession().session?.user.id;
  return useQuery({
    queryKey: ['event-contact', eventId, user],
    enabled: !!eventId,
    // The phone column is refused to everyone: name the others.
    queryFn: () =>
      unwrap<EventContact | null>(
        supabase.from('event_contacts').select('event_id, name, email').eq('event_id', eventId).maybeSingle(),
      ),
  });
}

export function useContactPhone(eventId: string, enabled: boolean) {
  return usePrivateQuery(
    ['event-contact-phone', eventId],
    () => unwrap(supabase.rpc('event_contact_phone', { p_event_id: eventId })),
    !!eventId && enabled,
  );
}

// Each list is saved whole: a row left out is removed, and the list order is the order shown.
export function useSetSpeakers(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (items: SpeakerInput[]) =>
      unwrap(supabase.rpc('set_event_speakers', { p_event_id: eventId, p_speakers: items })),
    onSuccess: () => invalidate(client, ['event-speakers', eventId], ['change-log']),
  });
}

export function useSetFaqs(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (items: FaqInput[]) =>
      unwrap(supabase.rpc('set_event_faqs', { p_event_id: eventId, p_faqs: items })),
    onSuccess: () => invalidate(client, ['event-faqs', eventId], ['change-log']),
  });
}

export function useSetContact(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (contact: ContactInput | null) => {
      await unwrap(supabase.rpc('set_event_contact', { p_event_id: eventId, p_contact: contact }));
    },
    onSuccess: () =>
      invalidate(client, ['event-contact', eventId], ['event-contact-phone', eventId], ['change-log']),
  });
}

export function useAgenda(eventId: string) {
  const user = useSession().session?.user.id;
  return useQuery({
    queryKey: ['event-agenda', eventId, user],
    enabled: !!eventId,
    queryFn: () =>
      unwrap(
        supabase.from('event_agenda').select('*').eq('event_id', eventId).order('start_time').order('position'),
      ),
  });
}

export function useSetAgenda(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (items: AgendaInput[]) =>
      unwrap(supabase.rpc('set_event_agenda', { p_event_id: eventId, p_items: items })),
    onSuccess: () => invalidate(client, ['event-agenda', eventId], ['change-log']),
  });
}

/** This person's own place on the team, or null for someone who is not on it. */
export function useMyTeamPlace(eventId: string) {
  const user = useSession().session?.user.id;
  return usePrivateQuery(
    ['my-team-place', eventId],
    () =>
      unwrap<{ show_me: boolean; show_phone: boolean } | null>(
        supabase
          .from('event_helpers')
          .select('show_me, show_phone')
          .eq('event_id', eventId)
          .eq('user_id', user ?? '')
          .maybeSingle(),
      ),
    !!eventId,
  );
}

export function useSetMyVisibility(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ showMe, showPhone }: { showMe: boolean; showPhone: boolean }) => {
      await unwrap(
        supabase.rpc('set_my_event_visibility', { p_event_id: eventId, p_show_me: showMe, p_show_phone: showPhone }),
      );
    },
    onSuccess: () => invalidate(client, ['my-team-place', eventId], ['event-public-team', eventId]),
  });
}

export function useEventPageContent(eventId: string) {
  const { session } = useSession();
  const user = session?.user.id;
  const speakers = useSpeakers(eventId);
  const agenda = useAgenda(eventId);
  const faqs = useFaqs(eventId);
  const contact = useContact(eventId);
  // Phone numbers depend on who asks, so they are never kept for another account.
  const team = useQuery({
    queryKey: ['event-public-team', eventId, user],
    enabled: !!eventId,
    gcTime: 0,
    queryFn: () => unwrap(supabase.rpc('event_public_team', { p_event_id: eventId })),
  });
  const phone = useContactPhone(eventId, !!contact.data);

  const parts = [speakers, agenda, faqs, contact, team, phone];
  return {
    speakers: speakers.data ?? [],
    agenda: agenda.data ?? [],
    faqs: faqs.data ?? [],
    contact: contact.data ?? null,
    contactPhone: phone.data ?? null,
    team: team.data ?? [],
    failed: parts.some((part) => part.isError && part.data === undefined),
    retry: () => parts.forEach((part) => part.isError && void part.refetch()),
  };
}
