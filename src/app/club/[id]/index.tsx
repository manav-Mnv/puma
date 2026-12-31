import { Link, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { EventCard } from '@/components/event-card';
import { ListRow } from '@/components/list-row';
import { SAMPLES_ENABLED, findSampleClub, type SampleClub } from '@/components/sample-t51-rest-data';
import { Card, Notice, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { StagePage, StageTitle } from '@/components/stage-page';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { ReadingWidth, Spacing } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';
import { useDepartments } from '@/lib/api/admin';
import {
  useClubEvents,
  useClubMemberCount,
  useClubPastEvents,
  useClubs,
  usePortalAccess,
  useToggleMembership,
} from '@/lib/api/portal';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';
import { t51Rest } from '@/lib/strings/t51-rest';

const t = strings.clubs;
const ct = t51Rest.clubs;

function sampleBreadcrumb(club: SampleClub): string {
  const parts = [club.university];
  if (club.institute) parts.push(club.institute);
  if (club.department) parts.push(club.department);
  return parts.join(ct.breadcrumbSep);
}

function sampleScopeLabel(club: SampleClub): string {
  if (club.scope === 'department' && club.department) return ct.scopeDepartmentTag(club.department);
  if (club.scope === 'institute' && club.institute) return ct.scopeInstituteTag(club.institute);
  return ct.scopeUniversityTag;
}

function SampleClubDetail({ club }: { club: SampleClub }) {
  const wide = useWide();
  const [joined, setJoined] = useState(club.joined);
  const [note, setNote] = useState<string | null>(null);
  const memberCount = club.memberCount + (joined === club.joined ? 0 : joined ? 1 : -1);

  const action = (
    <View style={styles.actionInner}>
      {note ? <Notice tone="success">{note}</Notice> : null}
      <View style={styles.action}>
        <View style={styles.flex}>
          <ThemedText style={styles.bold}>{t.members(memberCount)}</ThemedText>
          <ThemedText type="small">{club.onTeam ? t.onTeam : joined ? t.youJoined : t.joinHint}</ThemedText>
        </View>
        {club.onTeam ? (
          <Button
            label={t.manageTeam}
            onPress={() => router.push({ pathname: '/club/[id]/team', params: { id: club.id } })}
          />
        ) : (
          <Button
            label={joined ? t.leave : t.join}
            accessibilityLabel={`${joined ? t.leave : t.join} ${club.name}`}
            variant={joined ? 'secondary' : 'primary'}
            onPress={() => {
              const nextJoined = !joined;
              setJoined(nextJoined);
              setNote(nextJoined ? ct.joinedSampleNote : ct.leftSampleNote);
            }}
          />
        )}
      </View>
    </View>
  );

  return (
    <StagePage title={club.name} backTo="/clubs" action={action}>
      <StageTitle>{club.name}</StageTitle>
      <View style={styles.tagRow}>
        <Tag label={sampleScopeLabel(club)} tone="info" />
        <Tag label={ct.sampleTag} tone="warning" />
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.medium}>
        {sampleBreadcrumb(club)}
      </ThemedText>
      <Notice tone="info">{ct.sampleNotice}</Notice>
      <ThemedText>{club.description}</ThemedText>
      {wide ? action : null}

      {club.onTeam ? (
        <Card>
          <ThemedText type="heading">{ct.adminToolsTitle}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {ct.adminToolsHint}
          </ThemedText>
          <ListRow
            icon="users"
            label={t.manageTeam}
            href={{ pathname: '/club/[id]/team', params: { id: club.id } }}
          />
          <ThemedText type="smallBold">{ct.draftsTitle}</ThemedText>
          {club.draftEvents.length ? (
            club.draftEvents.map((ev) => (
              <View key={ev.id} style={styles.draftRow}>
                <View style={styles.flex}>
                  <ThemedText type="smallBold">{ev.title}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {formatEventDate(ev.starts_at)} · {ev.venue}
                  </ThemedText>
                </View>
                <Tag
                  label={ev.status === 'pending' ? ct.eventStatusPending : ct.eventStatusDraft}
                  tone={ev.status === 'pending' ? 'warning' : 'info'}
                />
              </View>
            ))
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              {ct.draftsEmpty}
            </ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {ct.setupEventNote}
          </ThemedText>
        </Card>
      ) : null}

      <SectionTitle>{t.nextTitle}</SectionTitle>
      {!club.upcomingEvents.length ? <ThemedText>{t.nothingNext}</ThemedText> : null}
      {club.upcomingEvents.map((ev) => {
        const card = (
          <Card>
            <View style={styles.past}>
              <Badge badge={badgeFor(ev.title)} size={62} />
              <View style={styles.flex}>
                <ThemedText style={styles.bold}>{ev.title}</ThemedText>
                <ThemedText type="small" style={styles.medium}>
                  {formatEventDate(ev.starts_at)}, {formatEventTimeRange(ev.starts_at, ev.ends_at)}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {ev.venue} · {strings.events.going(ev.registered_count)}
                </ThemedText>
              </View>
            </View>
          </Card>
        );
        return ev.registerId ? (
          <Pressable
            key={ev.id}
            accessibilityRole="link"
            accessibilityLabel={ev.title}
            onPress={() => router.push({ pathname: '/event/[id]/register', params: { id: ev.registerId! } } as Href)}>
            {card}
          </Pressable>
        ) : (
          <View key={ev.id}>{card}</View>
        );
      })}
      {club.upcomingEvents.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          {ct.upcomingSampleHint}
        </ThemedText>
      ) : null}

      {club.pastEvents.length ? (
        <>
          <SectionTitle>{t.pastTitle}</SectionTitle>
          {club.pastEvents.map((ev) => (
            <View key={ev.id} style={styles.past}>
              <Badge badge={badgeFor(ev.title)} size={58} />
              <View style={styles.flex}>
                <ThemedText style={styles.bold}>{ev.title}</ThemedText>
                <ThemedText type="small" style={styles.medium}>
                  {t.came(formatEventDate(ev.starts_at), ev.came)}
                </ThemedText>
              </View>
            </View>
          ))}
        </>
      ) : null}
    </StagePage>
  );
}

function LiveClubDetail({ id }: { id: string }) {
  const wide = useWide();
  const clubs = useClubs();
  const club = clubs.data?.find((c) => c.id === id && c.status === 'approved');
  const departments = useDepartments();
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

  const department = departments.data?.find((d) => d.id === club.department_id)?.label;
  const breadcrumb = department
    ? `${strings.university}${ct.breadcrumbSep}${department}`
    : strings.university;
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
      <ThemedText type="small" themeColor="textSecondary" style={styles.medium}>
        {breadcrumb}
      </ThemedText>
      {club.description ? <ThemedText>{club.description}</ThemedText> : null}
      {department ? <ThemedText style={styles.medium}>{t.inDepartment(department)}</ThemedText> : null}
      {wide ? action : null}
      {club.onTeam || isAdmin ? (
        <Card>
          <ThemedText type="heading">{ct.adminToolsTitle}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {ct.liveAdminToolsHint}
          </ThemedText>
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

/** A club's own page: checks sample clubs first so no invalid UUID queries reach Supabase. */
export default function ClubScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sample = SAMPLES_ENABLED ? findSampleClub(id) : undefined;
  if (sample) return <SampleClubDetail club={sample} />;
  if (!id || id.startsWith('sample-')) {
    return (
      <StagePage backTo="/clubs">
        <Notice>{t.notFound}</Notice>
      </StagePage>
    );
  }
  return <LiveClubDetail id={id} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: 700 },
  medium: { fontWeight: 500 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  draftRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  past: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  actionInner: { width: '100%', maxWidth: ReadingWidth, gap: Spacing.two },
  action: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
