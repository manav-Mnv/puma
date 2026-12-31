import { useWide } from './use-wide';

import { MenuWidth } from '@/constants/theme';
import { useReviewQueue } from '@/lib/api/portal';
import { useMyProfile } from '@/lib/api/profile';
import { useMyRoles } from '@/lib/api/roles';
import { useSession } from '@/lib/api/session';
import { staffMenu, staffTitle } from '@/lib/staff-menu';

/** The left menu's pages for the signed-in person. Empty means the present look. Website only. */
export function useStaffMenu() {
  const wide = useWide(MenuWidth);
  const { session } = useSession();
  const profile = useMyProfile().data;
  const roles = useMyRoles(wide).data;
  const role = session && profile?.onboarded_at ? profile.role : undefined;
  const items = staffMenu({ wideWebsite: wide, role, roles });
  // Only people with an Approvals item ever ask for the queue.
  const queue = useReviewQueue(items.some((item) => item.key === 'approvals'));
  const who = items.length ? staffTitle(role!, roles) : { title: '', place: null };
  return { items, waiting: queue.data?.length ?? 0, ...who };
}
