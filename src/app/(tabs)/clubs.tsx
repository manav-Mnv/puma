import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { SAMPLES_ENABLED, SAMPLE_CLUBS, type ClubScope, type SampleClub } from '@/components/sample-t51-rest-data';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TabScreen } from '@/components/tab-screen';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, ReadingWidth, Spacing } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';
import { useDepartments } from '@/lib/api/admin';
import { useClubEvents, useClubs, usePortalAccess, useToggleMembership } from '@/lib/api/portal';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';
import { t51Rest } from '@/lib/strings/t51-rest';

const t = strings.clubs;
const ct = t51Rest.clubs;

type ScopeFilter = 'all' | ClubScope;
type ClubsMode = 'live' | 'sample';

const SCOPE_OPTIONS = [
  { value: 'all' as const, label: ct.scopeAll },
  { value: 'department' as const, label: ct.scopeDepartment },
  { value: 'institute' as const, label: ct.scopeInstitute },
  { value: 'university' as const, label: ct.scopeUniversity },
];

const MODE_OPTIONS = [
  { value: 'live' as const, label: ct.modeLive },
  { value: 'sample' as const, label: ct.modeSample },
];

function sampleScopeTag(club: SampleClub): string {
  if (club.scope === 'department' && club.department) return ct.scopeDepartmentTag(club.department);
  if (club.scope === 'institute' && club.institute) return ct.scopeInstituteTag(club.institute);
  return ct.scopeUniversityTag;
}

export default function ClubsScreen() {
  const wide = useWide();
  const clubs = useClubs();
  const events = useClubEvents();
  const departments = useDepartments();
  const toggle = useToggleMembership();
  const { isReviewer } = usePortalAccess();

  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [showSample, setShowSample] = useState(false);
  const [sampleJoined, setSampleJoined] = useState<Record<string, boolean>>({});

  const liveClubs = clubs.data ?? [];
  const activeMode: ClubsMode = SAMPLES_ENABLED && showSample ? 'sample' : 'live';
  const query = search.trim().toLowerCase();

  const deptLabel = (id: number | null) =>
    id === null ? undefined : departments.data?.find((d) => d.id === id)?.label;

  const filteredSample = SAMPLE_CLUBS.filter((club) => {
    if (scope !== 'all' && club.scope !== scope) return false;
    if (!query) return true;
    const haystack = [club.name, club.description, club.department ?? '', club.institute ?? '', club.university]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  const filteredLive = liveClubs.filter((club) => {
    const instituteId =
      'institute_id' in club && typeof club.institute_id === 'number' ? club.institute_id : null;
    if (scope === 'department' && club.department_id === null) return false;
    if (scope === 'institute' && (instituteId === null || club.department_id !== null)) return false;
    if (scope === 'university' && (instituteId !== null || club.department_id !== null)) return false;
    if (!query) return true;
    const dept = deptLabel(club.department_id) ?? '';
    return `${club.name} ${club.description ?? ''} ${dept}`.toLowerCase().includes(query);
  });

  const hasFilters = query.length > 0 || scope !== 'all';

  return (
    <TabScreen title={t.title} width={wide ? MaxContentWidth : ReadingWidth}>
      {isReviewer ? (
        <Button
          label={t.add}
          icon="plus"
          variant="secondary"
          style={wide ? styles.start : null}
          onPress={() => router.push('/manage/add-club')}
        />
      ) : null}

      <View style={styles.controls}>
        <TextField
          label={ct.searchLabel}
          hideLabel
          icon="search"
          placeholder={ct.searchPlaceholder}
          value={search}
          onChangeText={setSearch}
        />
        <View style={styles.filtersRow}>
          <ChipGroup label={ct.scopeLabel} hideLabel options={SCOPE_OPTIONS} value={scope} onChange={setScope} />
          {SAMPLES_ENABLED ? (
            <ChipGroup
              label={ct.modeLabel}
              hideLabel
              options={MODE_OPTIONS}
              value={activeMode}
              onChange={(next) => setShowSample(next === 'sample')}
            />
          ) : null}
        </View>
      </View>

      {activeMode === 'sample' ? (
        <>
          <Notice tone="info">{ct.sampleBanner}</Notice>
          {!filteredSample.length ? <Notice>{ct.sampleEmptyFiltered}</Notice> : null}
          <View style={wide ? styles.grid : styles.list}>
            {filteredSample.map((club) => {
              const next = club.upcomingEvents[0];
              const isJoined = sampleJoined[club.id] ?? club.joined;
              return (
                <View key={club.id} style={wide ? styles.cell : styles.club}>
                  <Link href={{ pathname: '/club/[id]', params: { id: club.id } }} asChild>
                    <Pressable accessibilityRole="link" style={styles.open}>
                      <Badge badge={badgeFor(club.name)} size={wide ? 92 : 62} />
                      <View style={styles.text}>
                        <ThemedText type="heading">{club.name}</ThemedText>
                        <View style={styles.tagRow}>
                          <Tag label={sampleScopeTag(club)} tone="info" />
                          <Tag label={ct.sampleTag} tone="warning" />
                        </View>
                        {wide && club.description ? (
                          <ThemedText type="small" numberOfLines={2}>
                            {club.description}
                          </ThemedText>
                        ) : null}
                        <ThemedText type="small" style={styles.next} numberOfLines={2}>
                          {next ? t.next(next.title, formatEventDate(next.starts_at)) : t.noNext}
                        </ThemedText>
                      </View>
                    </Pressable>
                  </Link>
                  {club.onTeam || isJoined ? (
                    <View>
                      <Tag label={club.onTeam ? t.yourTeam : t.joined} tone="success" />
                    </View>
                  ) : (
                    <Button
                      label={t.join}
                      accessibilityLabel={`${t.join} ${club.name}`}
                      onPress={() => setSampleJoined((prev) => ({ ...prev, [club.id]: true }))}
                    />
                  )}
                </View>
              );
            })}
          </View>
        </>
      ) : (
        <>
          {clubs.isPending ? <SkeletonList cover /> : null}
          {clubs.error ? <Notice tone="danger">{errorMessage(clubs.error)}</Notice> : null}
          {toggle.error ? <Notice tone="danger">{errorMessage(toggle.error)}</Notice> : null}
          {clubs.data && !clubs.data.length ? <Notice>{t.empty}</Notice> : null}
          {clubs.data && clubs.data.length > 0 && hasFilters && !filteredLive.length ? (
            <Notice>{ct.liveEmptyFiltered}</Notice>
          ) : null}
          <View style={wide ? styles.grid : styles.list}>
            {filteredLive.map((club) => {
              const open = club.status === 'approved';
              const next = events.data?.find((e) => e.club_id === club.id);
              const dept = deptLabel(club.department_id);
              const words = (
                <>
                  <Badge badge={badgeFor(club.name)} size={wide ? 92 : 62} />
                  <View style={styles.text}>
                    <ThemedText type="heading">{club.name}</ThemedText>
                    {dept ? <Tag label={ct.scopeDepartmentTag(dept)} tone="info" /> : null}
                    {wide && club.description ? (
                      <ThemedText type="small" numberOfLines={2}>
                        {club.description}
                      </ThemedText>
                    ) : null}
                    {open && events.data ? (
                      <ThemedText type="small" style={styles.next} numberOfLines={2}>
                        {next?.starts_at ? t.next(next.title ?? '', formatEventDate(next.starts_at)) : t.noNext}
                      </ThemedText>
                    ) : null}
                    {club.status === 'pending' ? <Tag label={t.statusPending} tone="warning" /> : null}
                    {club.status === 'rejected' ? (
                      <Notice tone="danger">{t.statusRejected(club.remarks ?? '')}</Notice>
                    ) : null}
                  </View>
                </>
              );
              return (
                <View key={club.id} style={wide ? styles.cell : styles.club}>
                  {open ? (
                    <Link href={{ pathname: '/club/[id]', params: { id: club.id } }} asChild>
                      <Pressable accessibilityRole="link" style={styles.open}>
                        {words}
                      </Pressable>
                    </Link>
                  ) : (
                    <View style={styles.open}>{words}</View>
                  )}
                  {!open ? null : club.onTeam || club.joined ? (
                    <View>
                      <Tag label={club.onTeam ? t.yourTeam : t.joined} tone="success" />
                    </View>
                  ) : (
                    <Button
                      label={t.join}
                      accessibilityLabel={`${t.join} ${club.name}`}
                      loading={toggle.isPending && toggle.variables?.clubId === club.id}
                      onPress={() => toggle.mutate({ clubId: club.id, join: true })}
                    />
                  )}
                </View>
              );
            })}
          </View>
        </>
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
  controls: { gap: Spacing.two },
  filtersRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  list: { gap: Spacing.three },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.four, marginTop: Spacing.two },
  club: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  cell: { flexBasis: 420, flexGrow: 1, maxWidth: 560, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: 3 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  next: { fontWeight: 500 },
});
