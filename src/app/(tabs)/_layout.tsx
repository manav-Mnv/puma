import AppTabs from '@/components/app-tabs';
import { useMyTickets } from '@/lib/api/tickets';

export default function TabLayout() {
  // Fetched before anyone asks: at the door there may be no internet.
  useMyTickets();
  return <AppTabs />;
}
