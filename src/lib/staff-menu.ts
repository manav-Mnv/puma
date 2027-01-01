import type { ScopedRole } from '@/lib/api/platform.types';
import { office } from '@/lib/strings/office';

export type MenuKey = keyof typeof office.items;
export type MenuItem = { key: MenuKey; href: string; /** Set when there are several clubs. */ club?: string };

type Who = {
  /** The website in a window wide enough for the menu and a wide page. Otherwise tabs. */
  wideWebsite: boolean;
  /** The profile's role; undefined while it loads. */
  role: string | undefined;
  /** What `my_roles` returned; undefined while it loads or after it failed. Staff do not wait for it. */
  roles: ScopedRole[] | undefined;
};

/** The same profile roles as the Create page's own guard (usePortalAccess). */
const STAFF_PROFILES = ['faculty', 'club_lead', 'ad', 'admin', 'super_admin'];

/** The pages of the left menu, or none for the present look. Several roles give the union. */
export function staffMenu({ wideWebsite, role, roles: loaded }: Who): MenuItem[] {
  if (!wideWebsite || !role) return [];
  const staff = STAFF_PROFILES.includes(role);
  const roles = loaded ?? [];
  // A student is staff only through my_roles.
  if (!staff && !roles.length) return [];

  const clubs = roles.filter((r) => r.role === 'club_admin' && r.scope_id);
  const department = role === 'ad';
  const university = role === 'admin' || role === 'super_admin';
  const institute = roles.some((r) => r.role === 'admin' && r.scope_type === 'institute');
  const items: (MenuItem | false)[] = [
    { key: 'events', href: '/' },
    department && { key: 'approvals', href: '/ad' },
    university && { key: 'approvals', href: '/manage' },
    staff && { key: 'create', href: '/create' },
    ...clubs.map((c): MenuItem => ({
      key: 'myClub',
      href: `/club/${c.scope_id}`,
      club: clubs.length > 1 ? (c.scope_name ?? undefined) : undefined,
    })),
    // Everyone keeps Clubs and their passes: the menu replaces the tabs that led there.
    { key: 'clubs', href: '/clubs' },
    university && { key: 'people', href: '/admin/roles' },
    (university || institute) && { key: 'numbers', href: '/super' },
    role === 'super_admin' && { key: 'log', href: '/admin/log' },
    { key: 'passes', href: '/tickets' },
    { key: 'profile', href: '/profile' },
  ];
  return items.filter((item): item is MenuItem => !!item);
}

/** The item to mark for a page, also for the pages that open from it. */
export function currentHref(path: string, items: MenuItem[]): string | undefined {
  if (path === '/' || path.startsWith('/event/')) return '/';
  // Lives under /manage but belongs to Clubs.
  if (path === '/manage/add-club') return '/clubs';
  const own = items.find((i) => i.href !== '/' && (path === i.href || path.startsWith(`${i.href}/`)));
  // Any club that is not the person's own.
  return own?.href ?? (path.startsWith('/club/') ? '/clubs' : undefined);
}

/** The highest role, as shown at the top of the menu, with the place it is for. */
export function staffTitle(role: string, loaded: ScopedRole[] | undefined): { title: string; place: string | null } {
  const roles = loaded ?? [];
  const has = (name: ScopedRole['role']) => roles.find((r) => r.role === name);
  const named = (key: keyof typeof office.roles, row?: ScopedRole) => ({
    title: office.roles[key],
    place: row?.scope_name ?? null,
  });
  if (role === 'super_admin') return named('super_admin');
  if (role === 'admin') return named('admin');
  if (role === 'ad') {
    // Institute or department only my_roles knows: no guess that would change a moment later.
    if (!loaded) return { title: '', place: null };
    const institute = roles.find((r) => r.role === 'admin' && r.scope_type === 'institute');
    return institute ? named('institute', institute) : named('ad', has('admin'));
  }
  const club = has('club_admin');
  if (club || role === 'club_lead') return named('organiser', club);
  // Faculty stay Faculty when they also run an event of their own.
  if (role === 'faculty') return named('faculty');
  if (has('event_admin')) return named('organiser', has('event_admin'));
  return has('coordinator') ? named('coordinator', has('coordinator')) : named('volunteer', has('volunteer'));
}
