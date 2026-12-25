import { useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { EmptyState } from '@/components/empty-state';
import { EventCard } from '@/components/event-card';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TabScreen } from '@/components/tab-screen';
import { TextField } from '@/components/text-field';
import { MaxContentWidth, ReadingWidth, Spacing } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';
import { useEvents } from '@/lib/api/events';
import { addDays, istToday, toIstParts } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.events;
type When = 'all' | 'today' | 'week';
const WHEN = [
  { value: 'all', label: t.whenAll },
  { value: 'today', label: t.whenToday },
  { value: 'week', label: t.whenWeek },
] as const;

export default function ExploreScreen() {
  const [search, setSearch] = useState('');
  const [when, setWhen] = useState<When>('all');
  const [today] = useState(istToday);
  const wide = useWide();
  const events = useEvents(search);

  const last = when === 'today' ? today : addDays(today, 6);
  const shown = (events.data ?? []).filter((e) => when === 'all' || toIstParts(e.starts_at!).date <= last);
  const [first, ...rest] = shown;
  const filtered = !!search.trim() || when !== 'all';

  return (
    <TabScreen
      title={t.title}
      width={wide ? MaxContentWidth : ReadingWidth}
      refreshControl={<RefreshControl refreshing={events.isRefetching} onRefresh={() => events.refetch()} />}>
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
      </View>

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
            <EventCard event={first} featured tall={wide} />
          </View>
          <View style={[styles.rest, wide && styles.restWide]}>
            {rest.map((e) => (
              <EventCard key={e.id} event={e} />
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
