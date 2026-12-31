// One club: what it does, its events, and for its team the people who run it.
// The database decides who may change the team.
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Ask, Line, Page, Panel, ui, useSaving } from './ui';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { DepartmentPicker } from '@/components/department-picker';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { useDepartments } from '@/lib/api/admin';
import {
  useClubEvents,
  useClubMemberCount,
  useClubPastEvents,
  useClubPeople,
  useClubs,
  usePortalAccess,
  useSetClubDepartment,
  useSetClubTeam,
  useToggleMembership,
} from '@/lib/api/portal';
import { useInstitutes, useMyProfile } from '@/lib/api/profile';
import { useIsScopeAdmin } from '@/lib/api/roles';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.clubs;

type Club = NonNullable<ReturnType<typeof useClubs>['data']>[number];
type Person = NonNullable<ReturnType<typeof useClubPeople>['data']>[number];

const toClubs = { label: strings.clubs.title, onPress: () => router.navigate('/clubs') };

export function OfficeClub() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const clubs = useClubs();
  const club = clubs.data?.find((c) => c.id === id && c.status === 'approved');

  if (!club) {
    const offline = clubs.isPending && clubs.fetchStatus === 'paused';
    return (
      <Page title={strings.clubs.title} back={toClubs}>
        {offline ? (
          <Notice tone="danger">{strings.office.event.offline}</Notice>
        ) : clubs.isPending ? (
          <SkeletonList rows={3} />
        ) : clubs.error ? (
          <Notice tone="danger">{errorMessage(clubs.error)}</Notice>
        ) : (
          <Notice>{strings.clubs.notFound}</Notice>
        )}
        {offline || clubs.error ? (
          <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => void clubs.refetch()} />
        ) : null}
      </Page>
    );
  }
  // A new key gives another club a fresh page.
  return <ClubPage key={club.id} club={club} />;
}

function ClubPage({ club }: { club: Club }) {
  const departments = useDepartments();
  const institutes = useInstitutes();
  const members = useClubMemberCount(club.id);
  const events = useClubEvents();
  const past = useClubPastEvents(club.id);
  const toggle = useToggleMembership();
  const { isAdmin } = usePortalAccess();
  // A department or institute admin runs the clubs under them without being on the team.
  const above = useIsScopeAdmin(club.institute_id, club.department_id);
  const runs = club.onTeam || isAdmin || above.data === true;
  const offline = events.isPending && events.fetchStatus === 'paused';

  const place =
    departments.data?.find((d) => d.id === club.department_id)?.label ??
    institutes.data?.find((i) => i.id === club.institute_id)?.name;
  const next = events.data?.filter((e) => e.club_id === club.id);

  return (
    <Page
      title={club.name}
      back={toClubs}
      lead={<Badge badge={badgeFor(club.name)} size={92} onWhite />}
      action={
        club.onTeam ? (
          <Button
            label={strings.clubs.createEvent}
            icon="plus"
            onPress={() => router.push({ pathname: '/create', params: { club: club.id } })}
          />
        ) : (
          <Button
            label={club.joined ? strings.clubs.leave : strings.clubs.join}
            accessibilityLabel={`${club.joined ? strings.clubs.leave : strings.clubs.join} ${club.name}`}
            variant={club.joined ? 'secondary' : 'primary'}
            loading={toggle.isPending}
            onPress={() => toggle.mutate({ clubId: club.id, join: !club.joined })}
          />
        )
      }>
      {toggle.error ? <Notice tone="danger">{errorMessage(toggle.error)}</Notice> : null}
      <View style={styles.about}>
        {club.description ? <ThemedText>{club.description}</ThemedText> : null}
        <ThemedText themeColor="textSecondary">
          {[
            place,
            members.data === undefined ? null : strings.clubs.members(members.data),
            club.onTeam ? strings.clubs.onTeam : club.joined ? strings.clubs.youJoined : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </ThemedText>
      </View>

      {runs ? <Team club={club} /> : null}
      {!runs && above.error ? (
        <>
          <Notice tone="danger">{errorMessage(above.error)}</Notice>
          <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => void above.refetch()} />
        </>
      ) : null}
      {isAdmin ? <Department club={club} /> : null}

      <ThemedText type="subtitle">{strings.clubs.nextTitle}</ThemedText>
      {offline ? <Notice tone="danger">{strings.office.event.offline}</Notice> : null}
      {events.isPending && !offline ? <SkeletonList rows={1} /> : null}
      {events.error ? <Notice tone="danger">{errorMessage(events.error)}</Notice> : null}
      {next && !next.length ? <ThemedText themeColor="textSecondary">{strings.clubs.nothingNext}</ThemedText> : null}
      {next?.length ? (
        <View role="list">
          {next.map((e) => (
            <EventLine key={e.id} id={e.id!} title={e.title ?? ''} detail={e.starts_at ? formatEventDate(e.starts_at) : ''} />
          ))}
        </View>
      ) : null}

      {past.error ? <Notice tone="danger">{errorMessage(past.error)}</Notice> : null}
      {past.data?.length ? (
        <>
          <ThemedText type="subtitle">{strings.clubs.pastTitle}</ThemedText>
          <View role="list">
            {past.data.map((e) => (
              <EventLine key={e.id} id={e.id} title={e.title} detail={strings.clubs.came(formatEventDate(e.starts_at), e.came)} />
            ))}
          </View>
        </>
      ) : null}
    </Page>
  );
}

function EventLine({ id, title, detail }: { id: string; title: string; detail: string }) {
  return (
    <View role="listitem">
      <Line>
        <Link href={{ pathname: '/event/[id]', params: { id } }} asChild>
          <Pressable accessibilityRole="link" style={styles.event}>
            <Badge badge={badgeFor(title)} size={48} onWhite />
            <View style={ui.flex}>
              <ThemedText style={ui.bold}>{title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {detail}
              </ThemedText>
            </View>
          </Pressable>
        </Link>
      </Line>
    </View>
  );
}

function Team({ club }: { club: Club }) {
  const me = useMyProfile().data?.id;
  const people = useClubPeople(club.id, true);
  const [done, setDone] = useState<string | null>(null);
  const words = strings.team;

  if (people.data === undefined) {
    if (people.fetchStatus === 'paused') return <Notice tone="danger">{strings.office.event.offline}</Notice>;
    if (!people.error) return <SkeletonList />;
    return (
      <>
        <Notice tone="danger">{errorMessage(people.error)}</Notice>
        <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => void people.refetch()} />
      </>
    );
  }

  const team = people.data.filter((p) => p.on_team);
  const others = people.data.filter((p) => !p.on_team);
  const row = (person: Person) => (
    <Row key={person.user_id} club={club} person={person} self={person.user_id === me} onDone={setDone} />
  );

  return (
    <>
      <View style={styles.about}>
        <ThemedText type="subtitle">{words.onTeam}</ThemedText>
        <ThemedText themeColor="textSecondary">{words.rule}</ThemedText>
      </View>
      {team.length < 2 ? <Notice tone="warning">{words.needsMore}</Notice> : null}
      {done ? (
        <View accessibilityLiveRegion="polite">
          <Notice tone="success">{done}</Notice>
        </View>
      ) : null}
      <View role="list">{team.map(row)}</View>
      <ThemedText type="subtitle">{words.members}</ThemedText>
      {others.length ? (
        <View role="list">{others.map(row)}</View>
      ) : (
        <ThemedText themeColor="textSecondary">{words.noMembers}</ThemedText>
      )}
    </>
  );
}

type RowProps = { club: Club; person: Person; self: boolean; onDone: (text: string | null) => void };

function Row({ club, person, self, onDone }: RowProps) {
  const change = useSetClubTeam(club.id);
  const { busy, problem, setProblem, run } = useSaving();
  const [asking, setAsking] = useState(false);
  const words = strings.team;
  const name = person.full_name ?? words.noName;
  const label = person.on_team ? words.remove : words.add;

  const set = (onTeam: boolean) =>
    run(async () => {
      await change.mutateAsync({ userId: person.user_id, onTeam });
      setAsking(false);
      onDone(onTeam ? t.onTeam(name) : t.removed(name));
    });

  return (
    <View role="listitem">
      <Line>
        <Badge badge={badgeFor(name, 'person')} size={48} onWhite />
        <View style={ui.flex}>
          <ThemedText style={ui.bold}>{self ? words.you(name) : name}</ThemedText>
          {person.id_ending ? (
            <ThemedText type="small" themeColor="textSecondary">
              {words.idEnding(person.id_ending)}
            </ThemedText>
          ) : null}
        </View>
        <Button
          label={label}
          accessibilityLabel={`${label}: ${name}`}
          variant={person.on_team ? 'secondary' : 'primary'}
          loading={busy && !asking}
          disabled={asking}
          onPress={() => {
            onDone(null);
            setProblem(null);
            if (person.on_team) setAsking(true);
            else void set(true);
          }}
        />
      </Line>
      {/* Taking yourself off cannot be undone by you, so every removal asks first. */}
      {asking ? (
        <Ask
          text={self ? t.leaveAsk : t.removeAsk(name)}
          yes={t.removeYes}
          busy={busy}
          onYes={() => void set(false)}
          onNo={() => {
            setAsking(false);
            setProblem(null);
          }}
        />
      ) : null}
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
    </View>
  );
}

function Department({ club }: { club: Club }) {
  const move = useSetClubDepartment(club.id);
  return (
    <Panel>
      <ThemedText style={ui.bold}>{strings.team.departmentTitle}</ThemedText>
      {move.error ? <Notice tone="danger">{errorMessage(move.error)}</Notice> : null}
      <DepartmentPicker
        label={strings.team.departmentHint}
        value={club.department_id}
        onChange={(departmentId) => move.mutate(departmentId)}
      />
    </Panel>
  );
}

const styles = StyleSheet.create({
  about: { gap: 4 },
  left: { alignSelf: 'flex-start' },
  event: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16 },
});
