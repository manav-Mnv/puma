import { useWide } from './use-wide';

import { useMyProfile } from '@/lib/api/profile';
import { useMyRoles } from '@/lib/api/roles';
import { useSession } from '@/lib/api/session';
import { staffMenu, staffTitle } from '@/lib/staff-menu';

/** The left menu's pages for the signed-in person. Empty means the present look. Website only. */
export function useStaffMenu() {
  const wide = useWide();
  const { session } = useSession();
  const profile = useMyProfile().data;
  const roles = useMyRoles(wide).data;
  const role = session && profile?.onboarded_at ? profile.role : undefined;
  const items = staffMenu({ wideWebsite: wide, role, roles });
  const who = items.length ? staffTitle(role!, roles!) : { title: '', place: null };
  return { items, ...who };
}
