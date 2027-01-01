// Where a club sits: the whole university, an institute, or a department.
import type { Places } from '@/lib/api/explore';
import { strings } from '@/lib/strings';

export type Level = 'university' | 'institute' | 'department';
type Sits = { department_id: number | null; institute_id: number | null };

export const levelOf = (club: Sits): Level =>
  club.department_id != null ? 'department' : club.institute_id != null ? 'institute' : 'university';

/** `names` runs from the widest place to the club's own. The university is not in it. */
export function placeNames(club: Sits, places: Places | undefined) {
  const department = places?.departments.find((d) => d.id === club.department_id);
  const instituteId = department ? department.institute_id : club.institute_id;
  const institute = places?.institutes.find((i) => i.id === instituteId);
  return [institute?.name, department?.name].filter((name): name is string => !!name);
}

/** Its own place, for the list. Nothing while the names are still loading. */
export function placeTag(club: Sits, places: Places | undefined) {
  return levelOf(club) === 'university' ? strings.clubs.universityWide : placeNames(club, places).at(-1);
}
