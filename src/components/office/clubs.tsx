// Every club, and adding one. The database decides who may add.
import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Empty, Line, NotAllowed, Page, Panel, ui, useSaving } from './ui';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { ClubPlaceFields, useClubPlace } from '@/components/club-place';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useDepartments } from '@/lib/api/admin';
import { useClubEvents, useClubMemberCount, useClubs, usePortalAccess, useToggleMembership } from '@/lib/api/portal';
import { useInstitutes } from '@/lib/api/profile';
import { useCreateClub } from '@/lib/api/roles';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.clubs;

type Club = NonNullable<ReturnType<typeof useClubs>['data']>[number];

/** `startAdding` is the old "Add a club" address: the same page with the form open. */
export function OfficeClubs({ startAdding = false }: { startAdding?: boolean }) {
  const access = usePortalAccess();
  const clubs = useClubs();
  const events = useClubEvents();
  const departments = useDepartments();
  const institutes = useInstitutes();
  const [adding, setAdding] = useState(startAdding);
  const [added, setAdded] = useState<string | null>(null);
  const [chosen, setChosen] = useState('all');

  if (startAdding) {
    // While the profile loads nothing is known yet.
    if (!access.role) {
      return (
        <Page title={strings.clubs.add}>
          <SkeletonList rows={4} />
        </Page>
      );
    }
    if (!access.isReviewer) return <NotAllowed />;
  }

  const offline = clubs.isPending && clubs.fetchStatus === 'paused';
  const failed = clubs.error ?? events.error;

  // The key keeps department and institute numbers apart.
  const placeOf = (club: Club) => {
    const department = departments.data?.find((d) => d.id === club.department_id);
    if (department) return { key: `d${department.id}`, label: department.label, chip: department.label };
    const institute = institutes.data?.find((i) => i.id === club.institute_id);
    return institute ? { key: `i${institute.id}`, label: institute.name, chip: t.wholeInstitute(institute.name) } : null;
  };
  const listed = (clubs.data ?? []).map((club) => ({ club, place: placeOf(club) }));
  const places = [...new Map(listed.flatMap(({ place }) => (place ? [[place.key, place.chip] as const] : [])))]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const filter = places.length > 1 && places.some((p) => p.value === chosen) ? chosen : 'all';
  const shown = listed.filter(({ place }) => filter === 'all' || place?.key === filter);

  return (
    <Page
      title={strings.clubs.title}
      action={
        access.isReviewer && !adding ? (
          <Button
            label={strings.clubs.add}
            icon="plus"
            onPress={() => {
              setAdded(null);
              setAdding(true);
            }}
          />
        ) : undefined
      }>
      {added ? (
        <View accessibilityLiveRegion="polite">
          <Notice tone="success">{t.added(added)}</Notice>
        </View>
      ) : null}
      {adding && access.isReviewer ? (
        <AddClub
          onClose={() => setAdding(false)}
          onAdded={(name) => {
            setAdding(false);
            setAdded(name);
            setChosen('all');
          }}
        />
      ) : null}
      {failed || offline ? (
        <>
          <Notice tone="danger">{offline ? strings.office.event.offline : errorMessage(failed)}</Notice>
          <Button
            label={strings.common.retry}
            variant="secondary"
            style={styles.left}
            onPress={() => {
              void clubs.refetch();
              void events.refetch();
            }}
          />
        </>
      ) : null}
      {clubs.isPending && !offline ? <SkeletonList rows={4} /> : null}
      {clubs.data && !clubs.data.length ? <Empty title={strings.clubs.empty} body={t.emptyBody} /> : null}
      {places.length > 1 ? (
        <ChipGroup label={t.showOf} options={[{ value: 'all', label: t.all }, ...places]} value={filter} onChange={setChosen} />
      ) : null}
      {clubs.data?.length ? (
        <View role="list">
          {shown.map(({ club, place }) => {
            const next = events.data?.find((e) => e.club_id === club.id);
            return (
              <Row
                key={club.id}
                club={club}
                place={place?.label}
                next={
                  !events.data
                    ? null
                    : next?.starts_at
                      ? strings.clubs.next(next.title ?? '', formatEventDate(next.starts_at))
                      : strings.clubs.noNext
                }
              />
            );
          })}
        </View>
      ) : null}
    </Page>
  );
}

function Row({ club, place, next }: { club: Club; place?: string; next: string | null }) {
  const members = useClubMemberCount(club.id);
  const toggle = useToggleMembership();
  const open = club.status === 'approved';
  const words = (
    <>
      <Badge badge={badgeFor(club.name)} size={58} onWhite />
      <View style={ui.flex}>
        <ThemedText style={ui.bold}>{club.name}</ThemedText>
        {club.description ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {club.description}
          </ThemedText>
        ) : null}
        {club.status === 'rejected' ? <Notice tone="danger">{strings.clubs.statusRejected(club.remarks ?? '')}</Notice> : null}
      </View>
    </>
  );

  return (
    <View role="listitem">
      <Line>
        {open ? (
          <Link href={{ pathname: '/club/[id]', params: { id: club.id } }} asChild>
            <Pressable accessibilityRole="link" style={styles.open}>
              {words}
            </Pressable>
          </Link>
        ) : (
          <View style={styles.open}>{words}</View>
        )}
        <View style={styles.facts}>
          {place ? <ThemedText style={ui.medium}>{place}</ThemedText> : null}
          {open && members.data !== undefined ? (
            <ThemedText type="small" themeColor="textSecondary">
              {strings.clubs.members(members.data)}
            </ThemedText>
          ) : null}
          {open && next ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
              {next}
            </ThemedText>
          ) : null}
        </View>
        <View style={styles.action}>
          {club.status === 'pending' ? (
            <Tag label={strings.clubs.statusPending} tone="warning" />
          ) : !open ? null : club.onTeam || club.joined ? (
            <Tag label={club.onTeam ? strings.clubs.yourTeam : strings.clubs.joined} tone="success" />
          ) : (
            <Button
              label={strings.clubs.join}
              accessibilityLabel={`${strings.clubs.join} ${club.name}`}
              variant="secondary"
              loading={toggle.isPending}
              onPress={() => toggle.mutate({ clubId: club.id, join: true })}
            />
          )}
        </View>
      </Line>
      {toggle.error ? <Notice tone="danger">{errorMessage(toggle.error)}</Notice> : null}
    </View>
  );
}

function AddClub({ onClose, onAdded }: { onClose: () => void; onAdded: (name: string) => void }) {
  const access = usePortalAccess();

  if (access.needsDepartment) return <Notice tone="warning">{strings.addClub.needsDepartment}</Notice>;
  // The form stays while a failed check is shown, so typed text is not lost.
  return (
    <>
      {access.scopeError ? (
        <>
          <Notice tone="danger">{errorMessage(access.scopeError)}</Notice>
          <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => void access.refetchScopes?.()} />
        </>
      ) : null}
      <AddForm access={access} onClose={onClose} onAdded={onAdded} />
    </>
  );
}

type FormProps = { access: ReturnType<typeof usePortalAccess>; onClose: () => void; onAdded: (name: string) => void };

function AddForm({ access, onClose, onAdded }: FormProps) {
  const words = strings.addClub;
  const create = useCreateClub();
  const place = useClubPlace(access);
  const { busy, problem, setProblem, run } = useSaving();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [lead, setLead] = useState('');

  const save = () => {
    if (name.trim().length < 3 || !lead.trim()) return setProblem(t.need);
    if (place.missing) return setProblem(t.needPlace);
    void run(async () => {
      const club = await create.mutateAsync({ name, description, lead, ...place.value });
      onAdded(club.name);
    });
  };

  return (
    <Panel>
      <View style={ui.form}>
        <ThemedText type="subtitle">{words.title}</ThemedText>
        <ThemedText themeColor="textSecondary">{words.hint}</ThemedText>
        <TextField label={words.name} value={name} onChangeText={setName} maxLength={80} autoFocus />
        <TextField label={words.description} value={description} onChangeText={setDescription} maxLength={2000} />
        <TextField
          label={words.lead}
          hint={words.leadHint}
          value={lead}
          onChangeText={setLead}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <ClubPlaceFields place={place} />
        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        <View style={ui.wrap}>
          <Button label={words.submit} loading={busy} onPress={save} />
          <Button label={strings.office.team.cancel} variant="plain" disabled={busy} onPress={onClose} />
        </View>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  left: { alignSelf: 'flex-start' },
  open: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 16 },
  facts: { width: 240, gap: 2 },
  action: { width: 120, alignItems: 'flex-end' },
});
