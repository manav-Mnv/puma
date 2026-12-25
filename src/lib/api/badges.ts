import { useMyCertificates } from '@/lib/api/certificates';
import { useMyTickets } from '@/lib/api/tickets';

/**
 * Badges I have won: one per event I attended. A certificate proves a finished event;
 * a checked-in ticket covers today's, before its certificates are out.
 */
export function useMyBadges() {
  const certificates = useMyCertificates();
  const tickets = useMyTickets();
  const titles = (certificates.data ?? []).map((c) => c.snapshot.event_title).reverse();
  for (const { checkedInAt, event } of tickets.data?.tickets ?? []) {
    if (checkedInAt && event.title && !titles.includes(event.title)) titles.push(event.title);
  }
  return { titles, isPending: certificates.isPending || tickets.isPending };
}
