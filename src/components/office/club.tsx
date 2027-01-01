// One club: what it does, its events, and for its team the people who run it.
// The database decides who may change the team.
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Ask, Line, Page, Panel, ui, useSaving } from './ui';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { DepartmentPicker } from '@/components/department-picker';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useDepartments } from '@/lib/api/admin';
import {
  useAddClubMember,
  useClubEvents,
  useClubMemberCount,
  useClubPastEvents,
  useClubPeople,
  useClubs,
  usePortalAccess,
  useRemoveClubMember,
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

/** Member rows on screen at first, and how many more each "Show more" gives. */
const PAGE = 20;

/** club_people gives no more than this. */
const LIST_LIMIT = 500;

/** What just worked, and the part of the page that says it. */
type Done = { at: 'team' | 'members'; text: string } | null;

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

      {/* Until the admin check answers, allow what an admin may do: the database still refuses others. */}
      {runs ? <Team club={club} admin={isAdmin || above.data !== false} /> : null}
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

/** The database allows no more than this on a team. */
const TEAM_MAX = 8;

/** Why the team cannot grow, or shrink, just now. */
type Limits = { full: string | null; floor: string | null };

function Team({ club, admin }: { club: Club; admin: boolean }) {
  const me = useMyProfile().data?.id;
  const people = useClubPeople(club.id, true);
  const [done, setDone] = useState<Done>(null);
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
  // An admin above the club may go down to one while handing it over.
  const limits: Limits = {
    full: team.length >= TEAM_MAX ? words.full : null,
    floor: team.length > (admin ? 1 : 2) ? null : admin ? words.lastOne : words.atTwo,
  };
  const row = (person: Person) => (
    <Row key={person.user_id} club={club} person={person} self={person.user_id === me} limits={limits} onDone={setDone} />
  );

  return (
    <>
      {/* Always there, so a screen reader hears the new size and the reason. */}
      <View accessibilityLiveRegion="polite" style={styles.about}>
        <View style={styles.heading}>
          <ThemedText type="subtitle">{words.onTeam}</ThemedText>
          <ThemedText themeColor="textSecondary">{words.size(team.length)}</ThemedText>
        </View>
        <ThemedText themeColor="textSecondary">{words.rule}</ThemedText>
        {/* With fewer than 2, the warning below already asks a team to add someone. */}
        {limits.floor && (team.length >= 2 || (admin && team.length === 1)) ? <Notice>{limits.floor}</Notice> : null}
      </View>
      {team.length < 2 ? <Notice tone="warning">{words.needsMore}</Notice> : null}
      {done?.at === 'team' ? (
        <View accessibilityLiveRegion="polite">
          <Notice tone="success">{done.text}</Notice>
        </View>
      ) : null}
      <View role="list">{team.map(row)}</View>
      <Members
        club={club}
        others={others}
        row={row}
        full={limits.full}
        done={done?.at === 'members' ? done.text : null}
        onDone={setDone}
        limited={people.data.length >= LIST_LIMIT}
      />
    </>
  );
}

type MembersProps = {
  club: Club;
  others: Person[];
  row: (person: Person) => ReactNode;
  full: string | null;
  done: string | null;
  onDone: (done: Done) => void;
  limited: boolean;
};

/** Everyone not on the team: add by number, search, and the list a page at a time. */
function Members({ club, others, row, full, done, onDone, limited }: MembersProps) {
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const [count, setCount] = useState(PAGE);
  const words = strings.team;
  const term = search.trim().toLowerCase();
  const found = others.filter(
    (p) => (p.full_name ?? words.noName).toLowerCase().includes(term) || !!p.id_ending?.toLowerCase().includes(term),
  );

  return (
    <>
      {/* Always there, so a screen reader hears what appears in it. */}
      <View accessibilityLiveRegion="polite" style={styles.about}>
        <ThemedText type="subtitle">{words.members}</ThemedText>
        {done ? <Notice tone="success">{done}</Notice> : null}
        {full ? <Notice>{full}</Notice> : null}
      </View>
      {adding ? (
        <AddMember club={club} onDone={onDone} onClose={() => setAdding(false)} />
      ) : (
        <Button
          label={words.addOpen}
          icon="plus"
          variant="secondary"
          style={styles.left}
          onPress={() => {
            onDone(null);
            setAdding(true);
          }}
        />
      )}
      {others.length ? (
        <>
          <View style={styles.search}>
            <TextField
              label={words.search}
              hideLabel
              icon="search"
              placeholder={words.search}
              value={search}
              onChangeText={(text) => {
                setSearch(text);
                setCount(PAGE);
              }}
            />
          </View>
          {limited ? <Notice>{words.listLimit}</Notice> : null}
          <View role="list">{found.slice(0, count).map(row)}</View>
          {found.length ? null : <ThemedText themeColor="textSecondary">{words.noMatch}</ThemedText>}
          {found.length > count ? (
            <Button label={words.showMore} variant="secondary" style={styles.left} onPress={() => setCount(count + PAGE)} />
          ) : null}
        </>
      ) : (
        <ThemedText themeColor="textSecondary">{words.noMembersStaff}</ThemedText>
      )}
    </>
  );
}

function AddMember({ club, onDone, onClose }: { club: Club; onDone: (done: Done) => void; onClose: () => void }) {
  const add = useAddClubMember(club.id);
  const { busy, problem, run } = useSaving();
  const [number, setNumber] = useState('');
  const words = strings.team;

  const send = () => {
    if (!number.trim()) return;
    onDone(null);
    void run(async () => {
      const added = await add.mutateAsync(number.trim());
      const say = added.already ? words.already : words.added;
      onDone({ at: 'members', text: say(added.full_name ?? words.noName, added.id_ending) });
      setNumber('');
    });
  };

  return (
    <Panel>
      <View style={ui.form}>
        <TextField
          label={words.number}
          hint={words.numberHint}
          value={number}
          onChangeText={setNumber}
          onSubmitEditing={send}
          // Enter keeps the cursor here for the next person.
          blurOnSubmit={false}
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus
        />
        {problem ? (
          // The shared text also speaks of an email, which this field does not take.
          <Notice tone="danger">{problem === strings.errors.person_not_found ? words.numberNotFound : problem}</Notice>
        ) : null}
        <View style={ui.wrap}>
          <Button label={words.addSend} loading={busy} disabled={!number.trim()} onPress={send} />
          <Button label={strings.office.team.cancel} variant="plain" disabled={busy} onPress={onClose} />
        </View>
      </View>
    </Panel>
  );
}

type RowProps = { club: Club; person: Person; self: boolean; limits: Limits; onDone: (done: Done) => void };

function Row({ club, person, self, limits, onDone }: RowProps) {
  const change = useSetClubTeam(club.id);
  const remove = useRemoveClubMember(club.id);
  const { busy, problem, setProblem, run } = useSaving();
  const [asking, setAsking] = useState<'team' | 'club' | null>(null);
  const words = strings.team;
  const name = person.full_name ?? words.noName;
  const label = person.on_team ? words.remove : words.add;
  const blocked = !!(person.on_team ? limits.floor : limits.full);
  // The page already says why, once; the row does not say it again.
  const said =
    (!!limits.full && problem === strings.errors.club_team_full) ||
    (!!limits.floor && problem === strings.errors.club_team_too_small);
  // Cleared, not only hidden, or they would come back when the limit lifts.
  if (blocked && asking === 'team') setAsking(null);
  if (said) setProblem(null);

  const set = (onTeam: boolean) =>
    run(async () => {
      await change.mutateAsync({ userId: person.user_id, onTeam });
      setAsking(null);
      onDone({ at: 'team', text: onTeam ? t.onTeam(name) : t.removed(name) });
    });

  const takeOut = () =>
    run(async () => {
      await remove.mutateAsync(person.user_id);
      setAsking(null);
      onDone({ at: 'members', text: words.memberRemoved(name) });
    });

  const close = () => {
    setAsking(null);
    setProblem(null);
  };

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
          disabled={!!asking || blocked}
          onPress={() => {
            onDone(null);
            setProblem(null);
            if (person.on_team) setAsking('team');
            else void set(true);
          }}
        />
        {/* The team is taken off the team first; the lead stays in the club. */}
        {person.on_team || person.user_id === club.lead_id ? null : (
          <Button
            label={words.removeMember}
            accessibilityLabel={`${words.removeMember}: ${name}`}
            variant="plain"
            disabled={busy || !!asking}
            onPress={() => {
              onDone(null);
              setProblem(null);
              setAsking('club');
            }}
          />
        )}
      </Line>
      {/* Taking yourself off cannot be undone by you, so every removal asks first. */}
      {asking === 'team' && !blocked ? (
        <Ask
          text={self ? t.leaveAsk : t.removeAsk(name)}
          yes={t.removeYes}
          busy={busy}
          onYes={() => void set(false)}
          onNo={close}
        />
      ) : null}
      {asking === 'club' ? (
        <Ask
          text={words.removeMemberAsk(name)}
          yes={words.removeMemberYes}
          busy={busy}
          onYes={() => void takeOut()}
          onNo={close}
        />
      ) : null}
      {problem && !said ? <Notice tone="danger">{problem}</Notice> : null}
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
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12 },
  left: { alignSelf: 'flex-start' },
  search: { maxWidth: 460 },
  event: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16 },
});
