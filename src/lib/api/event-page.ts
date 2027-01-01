// What an event page says about itself beyond the basics (T63): speakers, agenda, questions
// and answers, the contact and who is running it. The database decides who may see each part.
import { useQuery } from '@tanstack/react-query';

import type { EventContact } from './platform.types';
import { unwrap, usePrivateQuery } from './private-query';
import { useSession } from './session';

import { supabase } from '@/lib/supabase';

export type { EventAgendaItem, EventContact, EventFaq, EventSpeaker, PublicTeamMember } from './platform.types';

export function useEventPageContent(eventId: string) {
  const { session } = useSession();
  const user = session?.user.id;
  const speakers = useQuery({
    queryKey: ['event-speakers', eventId, user],
    enabled: !!eventId,
    queryFn: () =>
      unwrap(supabase.from('event_speakers').select('*').eq('event_id', eventId).order('position')),
  });
  const agenda = useQuery({
    queryKey: ['event-agenda', eventId, user],
    enabled: !!eventId,
    queryFn: () =>
      unwrap(
        supabase.from('event_agenda').select('*').eq('event_id', eventId).order('start_time').order('position'),
      ),
  });
  const faqs = useQuery({
    queryKey: ['event-faqs', eventId, user],
    enabled: !!eventId,
    queryFn: () => unwrap(supabase.from('event_faqs').select('*').eq('event_id', eventId).order('position')),
  });
  const contact = useQuery({
    queryKey: ['event-contact', eventId, user],
    enabled: !!eventId,
    // The phone column is refused to everyone: name the others.
    queryFn: () =>
      unwrap<EventContact | null>(supabase.from('event_contacts').select('event_id, name, email').eq('event_id', eventId).maybeSingle()),
  });
  // Phone numbers depend on who asks, so they are never kept for another account.
  const team = useQuery({
    queryKey: ['event-public-team', eventId, user],
    enabled: !!eventId,
    gcTime: 0,
    queryFn: () => unwrap(supabase.rpc('event_public_team', { p_event_id: eventId })),
  });
  const phone = usePrivateQuery(
    ['event-contact-phone', eventId],
    () => unwrap(supabase.rpc('event_contact_phone', { p_event_id: eventId })),
    !!eventId && !!contact.data,
  );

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
