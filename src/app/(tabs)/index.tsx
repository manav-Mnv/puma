import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { EventCard } from '@/components/event-card';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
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
  const wide = useWindowDimensions().width >= 760;
  const events = useEvents(search);

  const last = when === 'today' ? today : addDays(today, 6);
  const shown = (events.data ?? []).filter((e) => when === 'all' || toIstParts(e.starts_at!).date <= last);
  const [first, ...rest] = shown;
  const filtered = !!search.trim() || when !== 'all';

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={events.isRefetching} onRefresh={() => events.refetch()} />}>
          <ThemedText type="title" accessibilityRole="header">
            {strings.tabs.explore}
          </ThemedText>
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
          <ChipGroup label={t.when} hideLabel options={WHEN} value={when} onChange={setWhen} />

          {events.isPending ? <SkeletonList cover rows={4} /> : null}
          {events.error ? (
            <>
              <Notice tone="danger">{errorMessage(events.error)}</Notice>
              <Button label={strings.common.retry} variant="secondary" onPress={() => events.refetch()} />
            </>
          ) : null}
          {events.data && !first ? <Notice>{filtered ? t.emptySearch : t.empty}</Notice> : null}
          {first ? (
            <View style={styles.list}>
              <EventCard event={first} featured />
              <View style={[styles.rest, wide && styles.restWide]}>
                {rest.map((e) => (
                  <View key={e.id} style={wide ? styles.half : null}>
                    <EventCard event={e} />
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.three,
  },
  list: { gap: Spacing.five, marginTop: Spacing.two },
  rest: { gap: Spacing.four },
  restWide: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.four },
  half: { width: '48%' },
});
