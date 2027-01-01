import { Link, router, useLocalSearchParams } from 'expo-router';
import { use } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { EventCard } from '@/components/event-card';
import { ListRow } from '@/components/list-row';
import { OfficeClub } from '@/components/office/club';
import { Card, Notice, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { StagePage, StageTitle } from '@/components/stage-page';
import { ThemedText } from '@/components/themed-text';
import { ReadingWidth, Spacing } from '@/constants/theme';
import { OfficeLook } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { usePlaces } from '@/lib/api/explore';
import {
  useClubEvents,
  useClubMemberCount,
  useClubPastEvents,
  useClubs,
  usePortalAccess,
  useToggleMembership,
} from '@/lib/api/portal';
import { levelOf, placeNames } from '@/lib/club-places';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.clubs;

/** A club's own page: what is next, what it already did, and Join. Its team also creates events from here. */
export default function ClubRoute() {
  return use(OfficeLook) ? <OfficeClub /> : <ClubScreen />;
}

function ClubScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const wide = useWide();
  const clubs = useClubs();
  const club = clubs.data?.find((c) => c.id === id && c.status === 'approved');
  const places = usePlaces();
  const members = useClubMemberCount(id);
  const events = useClubEvents();
  const past = useClubPastEvents(id);
  const toggle = useToggleMembership();
  const { isAdmin } = usePortalAccess();

  if (!club) {
    return (
      <StagePage backTo="/clubs">
        {clubs.isPending ? <SkeletonList rows={2} /> : <Notice>{clubs.error ? errorMessage(clubs.error) : t.notFound}</Notice>}
      </StagePage>
    );
  }

  const names = placeNames(club, places.data);
  // A club of a place must not read as university-wide while the names load.
  const sits = levelOf(club) === 'university' || names.length ? [strings.university, ...names].join(' · ') : null;
  const next = events.data?.filter((e) => e.club_id === club.id);
  const action = (
    <View style={styles.actionInner}>
      {toggle.error ? <Notice tone="danger">{errorMessage(toggle.error)}</Notice> : null}
      <View style={styles.action}>
        <View style={styles.flex}>
          {members.data === undefined ? null : <ThemedText style={styles.bold}>{t.members(members.data)}</ThemedText>}
          <ThemedText type="small">{club.onTeam ? t.onTeam : club.joined ? t.youJoined : t.joinHint}</ThemedText>
        </View>
        {club.onTeam ? (
          <Button
            label={t.createEvent}
            onPress={() => router.push({ pathname: '/create', params: { club: club.id } })}
          />
        ) : (
          <Button
            label={club.joined ? t.leave : t.join}
            accessibilityLabel={`${club.joined ? t.leave : t.join} ${club.name}`}
            variant={club.joined ? 'secondary' : 'primary'}
            loading={toggle.isPending}
            onPress={() => toggle.mutate({ clubId: club.id, join: !club.joined })}
          />
        )}
      </View>
    </View>
  );

  return (
    <StagePage title={club.name} backTo="/clubs" action={action}>
      <StageTitle>{club.name}</StageTitle>
      {sits ? (
        <ThemedText type="small" style={styles.medium}>
          {sits}
        </ThemedText>
      ) : null}
      {club.description ? <ThemedText>{club.description}</ThemedText> : null}
      {wide ? action : null}
      {club.onTeam || isAdmin ? (
        <Card>
          <ThemedText type="heading">{t.organiserTools}</ThemedText>
          <ThemedText type="small">{t.organiserHint}</ThemedText>
          <ListRow
            icon="users"
            label={t.manageTeam}
            href={{ pathname: '/club/[id]/team', params: { id: club.id } }}
          />
        </Card>
      ) : null}

      <SectionTitle>{t.nextTitle}</SectionTitle>
      {events.isPending ? <SkeletonList rows={1} /> : null}
      {events.error ? <Notice tone="danger">{errorMessage(events.error)}</Notice> : null}
      {next && !next.length ? <ThemedText>{t.nothingNext}</ThemedText> : null}
      {next?.map((event) => <EventCard key={event.id} event={event} />)}

      {past.error ? <Notice tone="danger">{errorMessage(past.error)}</Notice> : null}
      {past.data?.length ? (
        <>
          <SectionTitle>{t.pastTitle}</SectionTitle>
          {past.data.map((event) => (
            <Link key={event.id} href={{ pathname: '/event/[id]', params: { id: event.id } }} asChild>
              <Pressable accessibilityRole="link" style={styles.past}>
                <Badge badge={badgeFor(event.title)} size={58} />
                <View style={styles.flex}>
                  <ThemedText style={styles.bold}>{event.title}</ThemedText>
                  <ThemedText type="small" style={styles.medium}>
                    {t.came(formatEventDate(event.starts_at), event.came)}
                  </ThemedText>
                </View>
              </Pressable>
            </Link>
          ))}
        </>
      ) : null}
    </StagePage>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: 700 },
  medium: { fontWeight: 500 },
  past: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  actionInner: { width: '100%', maxWidth: ReadingWidth, gap: Spacing.two },
  action: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
