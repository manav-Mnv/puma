// Narrowing the events list by institute, department or club.
import type { Places } from '@/lib/api/explore';

type Placed = { institute_id: number | null; department_id: number | null; club_id: string | null };

/** '' means all. */
export type Chosen = { institute: string; department: string; club: string };

export const NOWHERE: Chosen = { institute: '', department: '', club: '' };

/** A club's event also belongs to the club's department and institute. */
function placeOf(event: Placed, places: Places): Chosen {
  const club = places.clubs.find((c) => c.id === event.club_id);
  const department = event.department_id ?? club?.department_id ?? null;
  const institute =
    event.institute_id ?? places.departments.find((d) => d.id === department)?.institute_id ?? club?.institute_id ?? null;
  return { institute: String(institute ?? ''), department: String(department ?? ''), club: event.club_id ?? '' };
}

const fits = (place: Chosen, chosen: Chosen, keys: (keyof Chosen)[]) =>
  keys.every((k) => !chosen[k] || place[k] === chosen[k]);

export function inPlace(event: Placed, places: Places, chosen: Chosen) {
  return fits(placeOf(event, places), chosen, ['institute', 'department', 'club']);
}

/** Only places that have an event, plus the chosen one so it never vanishes from under the person. */
export function placeChoices(events: Placed[], places: Places, chosen: Chosen) {
  const placed = events.map((e) => placeOf(e, places));
  const inUse = (key: keyof Chosen, above: (keyof Chosen)[]) =>
    new Set([...placed.filter((p) => fits(p, chosen, above)).map((p) => p[key]), chosen[key]]);
  const institutes = inUse('institute', []);
  const departments = inUse('department', ['institute']);
  const clubs = inUse('club', ['institute', 'department']);

  const departmentList = places.departments.filter((d) => departments.has(String(d.id)));
  return {
    institute: places.institutes.filter((i) => institutes.has(String(i.id))).map((i) => ({ value: String(i.id), label: i.name })),
    // Two institutes can have a department of the same name.
    department: departmentList.map((d) => {
      const twin = departmentList.some((o) => o.id !== d.id && o.name === d.name);
      const institute = places.institutes.find((i) => i.id === d.institute_id)?.name;
      return { value: String(d.id), label: twin && institute ? `${d.name}, ${institute}` : d.name };
    }),
    club: places.clubs.filter((c) => clubs.has(c.id)).map((c) => ({ value: c.id, label: c.name })),
  };
}
