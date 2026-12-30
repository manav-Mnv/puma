import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { EmptyState } from '@/components/empty-state';
import { EventCard } from '@/components/event-card';
import { Icon } from '@/components/icon';
import {
  SAMPLE_EVENTS,
  sampleEventToFeedEvent,
  type FilterOption,
  type SampleEvent,
} from '@/components/sample-t51-data';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TabScreen } from '@/components/tab-screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useEvents, type FeedEvent } from '@/lib/api/events';
import { addDays, istToday, toIstParts } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';
import { t51Strings } from '@/lib/strings/t51';

const t = strings.events;
const ft = t51Strings.filters;
type When = 'all' | 'today' | 'week';
type SampleMode = 'auto' | 'sample' | 'live';

const WHEN = [
  { value: 'all', label: t.whenAll },
  { value: 'today', label: t.whenToday },
  { value: 'week', label: t.whenWeek },
] as const;

function unique(items: FilterOption[]): FilterOption[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.value)) return false;
    seen.add(item.value);
    return true;
  });
}

function matchesSearch(event: SampleEvent, term: string): boolean {
  if (!term) return true;
  const hay = [
    event.title,
    event.venue,
    event.organizer_name,
    event.clubName,
    event.departmentName,
    event.instituteName,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(term);
}

export default function ExploreScreen() {
  const theme = useTheme();
  const [search, setSearch] = useState('');
  const [when, setWhen] = useState<When>('all');
  const [instituteId, setInstituteId] = useState<string>('all');
  const [departmentId, setDepartmentId] = useState<string>('all');
  const [clubId, setClubId] = useState<string>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sampleMode, setSampleMode] = useState<SampleMode>('auto');
  const [unfilteredLiveEmpty, setUnfilteredLiveEmpty] = useState<boolean | null>(null);
  const [today] = useState(istToday);
  const wide = useWide();
  const events = useEvents(search);

  const term = search.trim().toLowerCase();
  const last = when === 'today' ? today : addDays(today, 6);

  if (!term && events.data) {
    const isEmpty = events.data.length === 0;
    if (unfilteredLiveEmpty !== isEmpty) setUnfilteredLiveEmpty(isEmpty);
  }
  const showingSample = sampleMode === 'sample' || (sampleMode === 'auto' && unfilteredLiveEmpty === true);

  const instituteOptions = useMemo(
    () => [
      { value: 'all', label: ft.allInstitutes },
      ...unique(SAMPLE_EVENTS.map((e) => ({ value: e.instituteId, label: e.instituteName }))),
    ],
    []
  );

  const departmentOptions = useMemo(() => {
    const scoped = instituteId === 'all' ? SAMPLE_EVENTS : SAMPLE_EVENTS.filter((e) => e.instituteId === instituteId);
    return [
      { value: 'all', label: ft.allDepartments },
      ...unique(scoped.map((e) => ({ value: e.departmentId, label: e.departmentName }))),
    ];
  }, [instituteId]);

  const clubOptions = useMemo(() => {
    const scoped = SAMPLE_EVENTS.filter(
      (e) =>
        (instituteId === 'all' || e.instituteId === instituteId) &&
        (departmentId === 'all' || e.departmentId === departmentId)
    );
    return [
      { value: 'all', label: ft.allClubs },
      ...unique(scoped.map((e) => ({ value: e.clubId, label: e.clubName }))),
    ];
  }, [instituteId, departmentId]);

  function onInstituteChange(next: string) {
    setInstituteId(next);
    setDepartmentId('all');
    setClubId('all');
  }

  function onDepartmentChange(next: string) {
    setDepartmentId(next);
    setClubId('all');
  }

  function onClubIdChange(next: string) {
    setClubId(next);
  }

  function clearOrgFilters() {
    setInstituteId('all');
    setDepartmentId('all');
    setClubId('all');
  }

  const activeOrgFilterCount =
    (instituteId !== 'all' ? 1 : 0) + (departmentId !== 'all' ? 1 : 0) + (clubId !== 'all' ? 1 : 0);

  const shownItems: { event: FeedEvent; sample?: SampleEvent }[] = useMemo(() => {
    if (showingSample) {
      return SAMPLE_EVENTS.filter((e) => {
        if (!matchesSearch(e, term)) return false;
        if (when !== 'all' && toIstParts(e.starts_at).date > last) return false;
        if (instituteId !== 'all' && e.instituteId !== instituteId) return false;
        if (departmentId !== 'all' && e.departmentId !== departmentId) return false;
        if (clubId !== 'all' && e.clubId !== clubId) return false;
        return true;
      }).map((e) => ({ event: sampleEventToFeedEvent(e), sample: e }));
    }

    const live = (events.data ?? []).filter((e) => {
      if (when !== 'all' && e.starts_at && toIstParts(e.starts_at).date > last) return false;
      if (activeOrgFilterCount > 0) {
        const hay = `${e.title ?? ''} ${e.organizer_name ?? ''} ${e.venue ?? ''}`.toLowerCase();
        const deptLabel = departmentOptions.find((d) => d.value === departmentId)?.label.toLowerCase();
        const clubLabel = clubOptions.find((c) => c.value === clubId)?.label.toLowerCase();
        const instLabel = instituteOptions.find((i) => i.value === instituteId)?.label.toLowerCase();
        if (clubId !== 'all' && clubLabel && !hay.includes(clubLabel)) return false;
        if (departmentId !== 'all' && deptLabel && !hay.includes(deptLabel)) return false;
        if (instituteId !== 'all' && instLabel && !hay.includes(instLabel)) return false;
      }
      return true;
    });
    return live.map((event) => ({ event }));
  }, [
    showingSample,
    term,
    when,
    last,
    instituteId,
    departmentId,
    clubId,
    events.data,
    activeOrgFilterCount,
    departmentOptions,
    clubOptions,
    instituteOptions,
  ]);

  const [first, ...rest] = shownItems;
  const filtered = Boolean(term) || when !== 'all' || activeOrgFilterCount > 0;
  const showFilterDrawer = wide || filtersOpen;

  const sampleToggle = (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: showingSample }}
      accessibilityLabel={showingSample ? ft.liveEvents : ft.samplePreview}
      onPress={() => setSampleMode(showingSample ? 'live' : 'sample')}
      style={({ pressed }) => [
        styles.toggleChip,
        { backgroundColor: showingSample ? theme.primary : theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <ThemedText
        type="smallBold"
        style={{ fontSize: 14, lineHeight: 18, color: showingSample ? theme.onPrimary : theme.text }}>
        {showingSample ? ft.liveEvents : ft.samplePreview}
      </ThemedText>
    </Pressable>
  );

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
        {wide ? sampleToggle : null}
      </View>

      {wide ? null : (
        <View style={styles.mobileControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: filtersOpen }}
            accessibilityLabel={activeOrgFilterCount > 0 ? ft.toggleActive(activeOrgFilterCount) : ft.toggle}
            onPress={() => setFiltersOpen((open) => !open)}
            style={({ pressed }) => [
              styles.toggleChip,
              { backgroundColor: filtersOpen || activeOrgFilterCount > 0 ? theme.primary : theme.backgroundElement },
              pressed && styles.pressed,
            ]}>
            <Icon
              name="gear"
              size={16}
              color={filtersOpen || activeOrgFilterCount > 0 ? theme.onPrimary : theme.text}
            />
            <ThemedText
              type="smallBold"
              style={{
                fontSize: 14,
                lineHeight: 18,
                color: filtersOpen || activeOrgFilterCount > 0 ? theme.onPrimary : theme.text,
              }}>
              {activeOrgFilterCount > 0 ? ft.toggleActive(activeOrgFilterCount) : ft.toggle}
            </ThemedText>
          </Pressable>
          {sampleToggle}
        </View>
      )}

      {showFilterDrawer ? (
        <View style={[styles.orgFilters, { backgroundColor: theme.backgroundElement }]}>
          <ChipGroup
            label={ft.institute}
            options={instituteOptions}
            value={instituteId}
            onChange={onInstituteChange}
          />
          <ChipGroup
            label={ft.department}
            options={departmentOptions}
            value={departmentId}
            onChange={onDepartmentChange}
          />
          <ChipGroup label={ft.club} options={clubOptions} value={clubId} onChange={onClubIdChange} />
          {activeOrgFilterCount > 0 ? (
            <Button label={ft.clear} variant="plain" onPress={clearOrgFilters} />
          ) : null}
        </View>
      ) : null}

      {showingSample ? <Notice tone="info">{ft.sampleBanner}</Notice> : null}

      {!showingSample && events.isPending ? <SkeletonList cover rows={4} /> : null}
      {!showingSample && events.error ? (
        <>
          <Notice tone="danger">{errorMessage(events.error)}</Notice>
          <Button label={strings.common.retry} variant="secondary" onPress={() => events.refetch()} />
        </>
      ) : null}
      {(showingSample || events.data) && !first ? (
        <EmptyState title={filtered ? t.emptySearch : t.empty} body={filtered ? t.emptySearchBody : t.emptyBody}>
          {activeOrgFilterCount > 0 ? (
            <Button label={ft.clear} variant="secondary" onPress={clearOrgFilters} />
          ) : null}
        </EmptyState>
      ) : null}
      {first ? (
        <View style={[styles.list, wide && styles.listWide]}>
          <View style={wide ? styles.poster : null}>
            <EventCard
              event={first.event}
              featured
              tall={wide}
              meta={
                first.sample
                  ? {
                      dayCount: first.sample.days.length,
                      clubName: first.sample.clubName,
                      departmentName: first.sample.departmentName,
                      guestsAllowed: first.sample.guestsAllowed,
                    }
                  : undefined
              }
            />
          </View>
          <View style={[styles.rest, wide && styles.restWide]}>
            {rest.map(({ event, sample }) => (
              <EventCard
                key={event.id}
                event={event}
                meta={
                  sample
                    ? {
                        dayCount: sample.days.length,
                        clubName: sample.clubName,
                        departmentName: sample.departmentName,
                        guestsAllowed: sample.guestsAllowed,
                      }
                    : undefined
                }
              />
            ))}
          </View>
        </View>
      ) : null}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  filters: { gap: Spacing.three },
  filtersWide: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  searchWide: { width: 320 },
  mobileControls: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, alignItems: 'center' },
  toggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
  },
  pressed: { opacity: 0.7 },
  orgFilters: { padding: Spacing.three, borderRadius: Radius.control, gap: Spacing.three },
  list: { gap: Spacing.four },
  listWide: { flexDirection: 'row', gap: 48, alignItems: 'flex-start' },
  poster: { flex: 1.25 },
  rest: { gap: Spacing.four },
  restWide: { flex: 1, gap: 30, paddingTop: Spacing.two },
});
