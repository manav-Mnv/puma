import { Button } from './button';
import { ChipGroup } from './chip-group';

import type { Places } from '@/lib/api/explore';
import { NOWHERE, placeChoices, type Chosen } from '@/lib/event-places';
import { strings } from '@/lib/strings';

const t = strings.events.filters;

type PlaceFiltersProps = {
  events: Parameters<typeof placeChoices>[0];
  places: Places;
  chosen: Chosen;
  onChange: (chosen: Chosen) => void;
};

/** One row of chips for each kind of place that has an event. A wider choice resets the ones inside it. */
export function PlaceFilters({ events, places, chosen, onChange }: PlaceFiltersProps) {
  const choices = placeChoices(events, places, chosen);
  const groups = [
    { key: 'institute', label: t.institute, reset: { department: '', club: '' } },
    { key: 'department', label: t.department, reset: { club: '' } },
    { key: 'club', label: t.club, reset: {} },
  ] as const;

  return (
    <>
      {groups.map(({ key, label, reset }) =>
        choices[key].length ? (
          <ChipGroup
            key={key}
            label={label}
            options={[{ value: '', label: t.all }, ...choices[key]]}
            value={chosen[key]}
            onChange={(value) => onChange(value === chosen[key] ? chosen : { ...chosen, [key]: value, ...reset })}
          />
        ) : null,
      )}
      {Object.values(chosen).some(Boolean) ? (
        <Button label={t.clear} variant="secondary" onPress={() => onChange(NOWHERE)} />
      ) : null}
    </>
  );
}
