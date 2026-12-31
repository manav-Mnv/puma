import type { ScopedRole } from '@/lib/api/platform.types';
import { office } from '@/lib/strings/office';

export type MenuKey = keyof typeof office.items;
export type MenuItem = { key: MenuKey; href: string; /** Set when there are several clubs. */ club?: string };

type Who = {
  /** The website in a wide window. Phones and the native apps have tabs. */
  wideWebsite: boolean;
  /** The profile's role; undefined while it loads. */
  role: string | undefined;
  /** What `my_roles` returned; undefined while it loads or after it failed. */
  roles: ScopedRole[] | undefined;
};

/** The same profile roles as the Create page's own guard (usePortalAccess). */
const STAFF_PROFILES = ['faculty', 'club_lead', 'ad', 'admin', 'super_admin'];

/** The pages of the left menu, or none for the present look. Several roles give the union. */
export function staffMenu({ wideWebsite, role, roles }: Who): MenuItem[] {
  if (!wideWebsite || !role || !roles) return [];
  const staff = STAFF_PROFILES.includes(role);
  if (!staff && !roles.length) return [];

  const clubs = roles.filter((r) => r.role === 'club_admin' && r.scope_id);
  const department = role === 'ad';
  const university = role === 'admin' || role === 'super_admin';
  const items: (MenuItem | false)[] = [
    { key: 'events', href: '/' },
    department && { key: 'approvals', href: '/ad' },
    university && { key: 'approvals', href: '/manage' },
    university && { key: 'people', href: '/admin/roles' },
    staff && { key: 'create', href: '/create' },
    ...clubs.map((c): MenuItem => ({
      key: 'myClub',
      href: `/club/${c.scope_id}`,
      club: clubs.length > 1 ? (c.scope_name ?? undefined) : undefined,
    })),
    (department || university) && { key: 'clubs', href: '/clubs' },
    role === 'super_admin' && { key: 'numbers', href: '/super' },
    role === 'super_admin' && { key: 'log', href: '/admin/log' },
    // Students keep their passes, also the ones who help run something.
    (role === 'student' || role === 'club_lead') && { key: 'passes', href: '/tickets' },
    { key: 'profile', href: '/profile' },
  ];
  return items.filter((item): item is MenuItem => !!item);
}

/** The highest role, as shown at the top of the menu, with the place it is for. */
export function staffTitle(role: string, roles: ScopedRole[]): { title: string; place: string | null } {
  const has = (name: ScopedRole['role']) => roles.find((r) => r.role === name);
  const named = (key: keyof typeof office.roles, row?: ScopedRole) => ({
    title: office.roles[key],
    place: row?.scope_name ?? null,
  });
  if (role === 'super_admin') return named('super_admin');
  if (role === 'admin') return named('admin');
  if (role === 'ad') return named('ad', has('admin'));
  const club = has('club_admin');
  if (club || role === 'club_lead') return named('organiser', club);
  // Faculty stay Faculty when they also run an event of their own.
  if (role === 'faculty') return named('faculty');
  if (has('event_admin')) return named('organiser', has('event_admin'));
  return has('coordinator') ? named('coordinator', has('coordinator')) : named('volunteer', has('volunteer'));
}
