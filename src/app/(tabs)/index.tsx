import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { EmptyState } from '@/components/empty-state';
import { EventCard } from '@/components/event-card';
import { Icon } from '@/components/icon';
import {
  SAMPLES_ENABLED,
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
import { useDepartments } from '@/lib/api/admin';
import { useEvents, type FeedEvent } from '@/lib/api/events';
import { useClubs } from '@/lib/api/portal';
import { useInstitutes } from '@/lib/api/profile';
import { addDays, istToday, toIstParts } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';
import { t51Strings } from '@/lib/strings/t51';

const t = strings.events;
const ft = t51Strings.filters;
type When = 'all' | 'today' | 'week';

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
  const [showSample, setShowSample] = useState(false);
  const [today] = useState(istToday);
  const wide = useWide();
  const institutes = useInstitutes();
  const departments = useDepartments();
  const clubs = useClubs();

  const term = search.trim().toLowerCase();
  const last = when === 'today' ? today : addDays(today, 6);
  const showingSample = SAMPLES_ENABLED && showSample;

  const liveInstituteId = !showingSample && instituteId !== 'all' ? Number(instituteId) : null;
  const liveDepartmentId = !showingSample && departmentId !== 'all' ? Number(departmentId) : null;
  const liveClubId = !showingSample && clubId !== 'all' ? clubId : null;
  const liveInstituteDepartmentIds = useMemo(() => {
    if (liveInstituteId == null) return null;
    return (departments.data ?? [])
      .filter((d) => d.institute_id === liveInstituteId)
      .map((d) => d.id);
  }, [departments.data, liveInstituteId]);

  const events = useEvents(
    search,
    showingSample
      ? undefined
      : {
          instituteId: liveInstituteId,
          departmentIds: liveInstituteDepartmentIds,
          departmentId: liveDepartmentId,
          clubId: liveClubId,
        },
  );

  const instituteOptions = useMemo(() => {
    if (showingSample) {
      return [
        { value: 'all', label: ft.allInstitutes },
        ...unique(SAMPLE_EVENTS.map((e) => ({ value: e.instituteId, label: e.instituteName }))),
      ];
    }
    return [
      { value: 'all', label: ft.allInstitutes },
      ...(institutes.data ?? []).filter((i) => !i.is_other).map((i) => ({ value: String(i.id), label: i.name })),
    ];
  }, [showingSample, institutes.data]);

  const departmentOptions = useMemo(() => {
    if (!showingSample) {
      const scoped =
        liveInstituteId == null
          ? (departments.data ?? [])
          : (departments.data ?? []).filter((d) => d.institute_id === liveInstituteId);
      return [
        { value: 'all', label: ft.allDepartments },
        ...scoped.map((d) => ({ value: String(d.id), label: d.label })),
      ];
    }
    const scoped = instituteId === 'all' ? SAMPLE_EVENTS : SAMPLE_EVENTS.filter((e) => e.instituteId === instituteId);
    return [
      { value: 'all', label: ft.allDepartments },
      ...unique(scoped.map((e) => ({ value: e.departmentId, label: e.departmentName }))),
    ];
  }, [showingSample, departments.data, instituteId, liveInstituteId]);

  const clubOptions = useMemo(() => {
    if (!showingSample) {
      const approved = (clubs.data ?? []).filter((c) => {
        if (c.status !== 'approved') return false;
        if (departmentId !== 'all') return String(c.department_id ?? '') === departmentId;
        if (liveInstituteId != null) {
          return (
            c.institute_id === liveInstituteId ||
            (c.department_id != null && (liveInstituteDepartmentIds ?? []).includes(c.department_id))
          );
        }
        return true;
      });
      return [
        { value: 'all', label: ft.allClubs },
        ...approved.map((c) => ({ value: c.id, label: c.name })),
      ];
    }
    const scoped = SAMPLE_EVENTS.filter(
      (e) =>
        (instituteId === 'all' || e.instituteId === instituteId) &&
        (departmentId === 'all' || e.departmentId === departmentId)
    );
    return [
      { value: 'all', label: ft.allClubs },
      ...unique(scoped.map((e) => ({ value: e.clubId, label: e.clubName }))),
    ];
  }, [showingSample, clubs.data, instituteId, departmentId, liveInstituteId, liveInstituteDepartmentIds]);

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
      return true;
    });
    return live.map((event) => ({ event }));
  }, [showingSample, term, when, last, instituteId, departmentId, clubId, events.data]);

  const [first, ...rest] = shownItems;
  const filtered = Boolean(term) || when !== 'all' || activeOrgFilterCount > 0;
  const showFilterDrawer = wide || filtersOpen;

  const sampleToggle = SAMPLES_ENABLED ? (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: showingSample }}
      accessibilityLabel={showingSample ? ft.liveEvents : ft.samplePreview}
      onPress={() => {
        clearOrgFilters();
        setShowSample((prev) => !prev);
      }}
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
  ) : null;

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
          {instituteOptions.length > 1 ? (
            <ChipGroup
              label={ft.institute}
              options={instituteOptions}
              value={instituteId}
              onChange={onInstituteChange}
            />
          ) : null}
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
