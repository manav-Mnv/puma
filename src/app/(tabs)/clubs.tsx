import { Link, router } from 'expo-router';
import { use, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { OfficeClubs } from '@/components/office/clubs';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TabScreen } from '@/components/tab-screen';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, ReadingWidth, Spacing } from '@/constants/theme';
import { OfficeLook } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { usePlaces } from '@/lib/api/explore';
import { useClubEvents, useClubs, usePortalAccess, useToggleMembership } from '@/lib/api/portal';
import { levelOf, placeNames, placeTag, type Level } from '@/lib/club-places';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.clubs;

const LEVELS = ['university', 'institute', 'department'] as const;

export default function ClubsRoute() {
  return use(OfficeLook) ? <OfficeClubs /> : <ClubsScreen />;
}

function ClubsScreen() {
  const wide = useWide();
  const clubs = useClubs();
  const events = useClubEvents();
  const toggle = useToggleMembership();
  const { isReviewer } = usePortalAccess();
  const places = usePlaces();
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<Level | 'all'>('all');

  const levels = LEVELS.filter((l) => clubs.data?.some((club) => levelOf(club) === l));
  // A level can empty on a refetch, and its chip goes with it.
  const chosen = levels.length > 1 && level !== 'all' && levels.includes(level) ? level : 'all';
  const words = search.trim().toLowerCase();
  const shown = clubs.data?.filter(
    (club) =>
      (chosen === 'all' || levelOf(club) === chosen) &&
      [club.name, club.description ?? '', ...placeNames(club, places.data)].join(' ').toLowerCase().includes(words),
  );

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
      {clubs.data?.length ? (
        <>
          <TextField
            label={t.search}
            hideLabel
            icon="search"
            placeholder={t.search}
            value={search}
            onChangeText={setSearch}
          />
          {levels.length > 1 ? (
            <ChipGroup
              label={t.level}
              hideLabel
              options={(['all', ...levels] as const).map((value) => ({ value, label: t.levels[value] }))}
              value={chosen}
              onChange={setLevel}
            />
          ) : null}
        </>
      ) : null}
      {clubs.isPending ? <SkeletonList cover /> : null}
      {clubs.error ? <Notice tone="danger">{errorMessage(clubs.error)}</Notice> : null}
      {places.error && !places.data ? <Notice tone="danger">{errorMessage(places.error)}</Notice> : null}
      {toggle.error ? <Notice tone="danger">{errorMessage(toggle.error)}</Notice> : null}
      {clubs.data && !clubs.data.length ? <Notice>{t.empty}</Notice> : null}
      {clubs.data?.length && shown && !shown.length && !places.isPending ? <Notice>{t.noMatch}</Notice> : null}
      <View style={wide ? styles.grid : styles.list}>
        {shown?.map((club) => {
          const open = club.status === 'approved';
          const next = events.data?.find((e) => e.club_id === club.id);
          const tag = placeTag(club, places.data);
          const row = (
            <>
              <Badge badge={badgeFor(club.name)} size={wide ? 92 : 62} />
              <View style={styles.text}>
                <ThemedText type="heading">{club.name}</ThemedText>
                {tag ? <Tag label={tag} tone="info" /> : null}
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
                {club.status === 'rejected' ? <Notice tone="danger">{t.statusRejected(club.remarks ?? '')}</Notice> : null}
              </View>
            </>
          );
          return (
            <View key={club.id} style={wide ? styles.cell : styles.club}>
              {open ? (
                <Link href={{ pathname: '/club/[id]', params: { id: club.id } }} asChild>
                  <Pressable accessibilityRole="link" style={styles.open}>
                    {row}
                  </Pressable>
                </Link>
              ) : (
                <View style={styles.open}>{row}</View>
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
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
  list: { gap: Spacing.three },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.four, marginTop: Spacing.two },
  club: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  cell: { flexBasis: 420, flexGrow: 1, maxWidth: 560, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: 3 },
  next: { fontWeight: 500 },
});
