import { use, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { EmptyState } from '@/components/empty-state';
import { EventCard } from '@/components/event-card';
import { OfficeEvents } from '@/components/office/events';
import { PlaceFilters } from '@/components/place-filters';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TabScreen } from '@/components/tab-screen';
import { TextField } from '@/components/text-field';
import { MaxContentWidth, ReadingWidth, Spacing } from '@/constants/theme';
import { OfficeLook } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useEvents } from '@/lib/api/events';
import { useDayCounts, usePlaces } from '@/lib/api/explore';
import { addDays, istToday, toIstParts } from '@/lib/datetime';
import { inPlace, NOWHERE, placeChoices } from '@/lib/event-places';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.events;
type When = 'all' | 'today' | 'week';
const WHEN = [
  { value: 'all', label: t.whenAll },
  { value: 'today', label: t.whenToday },
  { value: 'week', label: t.whenWeek },
] as const;

/** Staff at a computer get their own list of events; everyone else browses what's on. */
export default function HomeScreen() {
  return use(OfficeLook) ? <OfficeEvents /> : <ExploreScreen />;
}

function ExploreScreen() {
  const [search, setSearch] = useState('');
  const [when, setWhen] = useState<When>('all');
  const [today] = useState(istToday);
  const wide = useWide();
  const [chosen, setChosen] = useState(NOWHERE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The filters look through the 200 soonest events, far more than one campus has coming.
  const events = useEvents(search, 200);
  const placeList = usePlaces();
  const places = placeList.data;
  const ids = (events.data ?? []).map((e) => e.id!);
  const dayCounts = useDayCounts(ids);
  const days = dayCounts.data;
  const reload = () => {
    void events.refetch();
    void placeList.refetch();
    // refetch() ignores `enabled`, and there is nothing to ask about without events.
    if (ids.length) void dayCounts.refetch();
  };

  const last = when === 'today' ? today : addDays(today, 6);
  const inTime = (events.data ?? []).filter((e) => when === 'all' || toIstParts(e.starts_at!).date <= last);
  const shown = places ? inTime.filter((e) => inPlace(e, places, chosen)) : inTime;
  const [first, ...rest] = shown;
  const picked = Object.values(chosen).filter(Boolean).length;
  const filtered = !!search.trim() || when !== 'all' || !!picked;
  const canNarrow =
    !!places && (!!picked || Object.values(placeChoices(events.data ?? [], places, NOWHERE)).some((list) => list.length));

  return (
    <TabScreen
      title={t.title}
      width={wide ? MaxContentWidth : ReadingWidth}
      refreshControl={<RefreshControl refreshing={events.isRefetching} onRefresh={reload} />}>
      <View style={[styles.filters, wide && styles.filtersWide]}>
        <View style={wide ? styles.searchWide : null}>
          <TextField
            label={t.searchPlaceholder}
            hideLabel
            icon="search"
            placeholder={t.searchPlaceholder}
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
        <ChipGroup label={t.when} hideLabel options={WHEN} value={when} onChange={setWhen} />
        {canNarrow ? (
          <Button
            label={t.filters.button(picked)}
            variant="secondary"
            accessibilityState={{ expanded: filtersOpen }}
            onPress={() => setFiltersOpen(!filtersOpen)}
          />
        ) : null}
      </View>
      {filtersOpen && places ? (
        <PlaceFilters events={events.data ?? []} places={places} chosen={chosen} onChange={setChosen} />
      ) : null}

      {events.isPending ? <SkeletonList cover rows={4} /> : null}
      {events.error ? (
        <>
          <Notice tone="danger">{errorMessage(events.error)}</Notice>
          <Button label={strings.common.retry} variant="secondary" onPress={() => events.refetch()} />
        </>
      ) : null}
      {events.data && !first ? (
        <EmptyState title={filtered ? t.emptySearch : t.empty} body={filtered ? t.emptySearchBody : t.emptyBody} />
      ) : null}
      {first ? (
        <View style={[styles.list, wide && styles.listWide]}>
          <View style={wide ? styles.poster : null}>
            <EventCard event={first} days={days?.[first.id!]} featured tall={wide} />
          </View>
          <View style={[styles.rest, wide && styles.restWide]}>
            {rest.map((e) => (
              <EventCard key={e.id} event={e} days={days?.[e.id!]} />
            ))}
          </View>
        </View>
      ) : null}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  filters: { gap: Spacing.three },
  filtersWide: { flexDirection: 'row', alignItems: 'center' },
  searchWide: { width: 340 },
  list: { gap: Spacing.four },
  listWide: { flexDirection: 'row', gap: 48, alignItems: 'flex-start' },
  poster: { flex: 1.25 },
  rest: { gap: Spacing.four },
  restWide: { flex: 1, gap: 30, paddingTop: Spacing.two },
});
