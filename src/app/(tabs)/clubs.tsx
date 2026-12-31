import { Link, router } from 'expo-router';
import { use } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { OfficeClubs } from '@/components/office/clubs';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TabScreen } from '@/components/tab-screen';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, ReadingWidth, Spacing } from '@/constants/theme';
import { OfficeLook } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useClubEvents, useClubs, usePortalAccess, useToggleMembership } from '@/lib/api/portal';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.clubs;

export default function ClubsRoute() {
  return use(OfficeLook) ? <OfficeClubs /> : <ClubsScreen />;
}

function ClubsScreen() {
  const wide = useWide();
  const clubs = useClubs();
  const events = useClubEvents();
  const toggle = useToggleMembership();
  const { isReviewer } = usePortalAccess();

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
      {clubs.isPending ? <SkeletonList cover /> : null}
      {clubs.error ? <Notice tone="danger">{errorMessage(clubs.error)}</Notice> : null}
      {toggle.error ? <Notice tone="danger">{errorMessage(toggle.error)}</Notice> : null}
      {clubs.data && !clubs.data.length ? <Notice>{t.empty}</Notice> : null}
      <View style={wide ? styles.grid : styles.list}>
        {clubs.data?.map((club) => {
          const open = club.status === 'approved';
          const next = events.data?.find((e) => e.club_id === club.id);
          const words = (
            <>
              <Badge badge={badgeFor(club.name)} size={wide ? 92 : 62} />
              <View style={styles.text}>
                <ThemedText type="heading">{club.name}</ThemedText>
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
