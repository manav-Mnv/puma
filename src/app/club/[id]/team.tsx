import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { DepartmentPicker } from '@/components/department-picker';
import { SAMPLES_ENABLED, findSampleClub, type SampleClub, type SampleClubPerson } from '@/components/sample-t51-rest-data';
import { Card, Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';
import { useClubPeople, useClubs, usePortalAccess, useSetClubDepartment, useSetClubTeam } from '@/lib/api/portal';
import { useMyProfile } from '@/lib/api/profile';
import { errorMessage, strings } from '@/lib/strings';
import { t51Rest, type ClubTeamRoleKey } from '@/lib/strings/t51-rest';

const t = strings.team;
const ct = t51Rest.clubs;

const ROLE_OPTIONS: { value: ClubTeamRoleKey; label: string }[] = [
  { value: 'club_admin', label: ct.roles.club_admin },
  { value: 'team_lead', label: ct.roles.team_lead },
  { value: 'coordinator', label: ct.roles.coordinator },
  { value: 'volunteer', label: ct.roles.volunteer },
];

function SampleClubTeam({ club }: { club: SampleClub }) {
  const wide = useWide();
  const back = { pathname: '/club/[id]', params: { id: club.id } } as const;
  const [people, setPeople] = useState<SampleClubPerson[]>(club.people);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const team = people.filter((p) => p.on_team);
  const members = people.filter((p) => !p.on_team);

  function toggleTeam(person: SampleClubPerson) {
    setWarning(null);
    if (person.on_team) {
      if (team.length <= 2) {
        setWarning(ct.teamMinWarning);
        return;
      }
      if (editingRoleId === person.user_id) setEditingRoleId(null);
      setPeople((prev) =>
        prev.map((p) => (p.user_id === person.user_id ? { ...p, on_team: false, role: null } : p))
      );
      return;
    }
    if (team.length >= 5) {
      setWarning(ct.teamFullWarning);
      return;
    }
    setPeople((prev) =>
      prev.map((p) => (p.user_id === person.user_id ? { ...p, on_team: true, role: 'coordinator' } : p))
    );
  }

  function setRole(userId: string, role: ClubTeamRoleKey) {
    setWarning(null);
    setPeople((prev) => prev.map((p) => (p.user_id === userId ? { ...p, role } : p)));
  }

  return (
    <Screen title={club.name} backTo={back}>
      <Tag label={ct.sampleTag} tone="warning" />
      {!wide || Platform.OS !== 'web' ? <Notice tone="info">{ct.teamWebFirstNotice}</Notice> : null}
      <Notice tone="info">{ct.teamSampleNotice}</Notice>
      <ThemedText themeColor="textSecondary">{t.rule}</ThemedText>
      <Tag label={ct.teamCount(team.length)} tone={team.length < 2 ? 'warning' : 'info'} />
      {warning ? <Notice tone="warning">{warning}</Notice> : null}

      <SectionTitle>{t.onTeam}</SectionTitle>
      {team.length < 2 ? <Notice tone="warning">{t.needsMore}</Notice> : null}
      {team.map((person) => {
        const isEditingRole = editingRoleId === person.user_id;
        const currentRole = person.role ?? 'coordinator';
        return (
          <Card key={person.user_id}>
            <View style={styles.row}>
              <View style={styles.text}>
                <ThemedText type="smallBold">{person.full_name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {t.idEnding(person.id_ending)}
                </ThemedText>
              </View>
              <Button
                label={t.remove}
                accessibilityLabel={`${t.remove}: ${person.full_name}`}
                variant="secondary"
                onPress={() => toggleTeam(person)}
              />
            </View>
            <View style={styles.roleRow}>
              <Tag label={ct.roles[currentRole]} tone="info" />
              <Button
                label={isEditingRole ? ct.hideRole : ct.changeRole}
                accessibilityLabel={`${isEditingRole ? ct.hideRole : ct.changeRole}: ${person.full_name}`}
                variant="plain"
                onPress={() => setEditingRoleId(isEditingRole ? null : person.user_id)}
              />
            </View>
            {isEditingRole ? (
              <ChipGroup
                label={ct.teamRoleAction(person.full_name)}
                hideLabel
                options={ROLE_OPTIONS}
                value={currentRole}
                onChange={(nextRole) => setRole(person.user_id, nextRole)}
              />
            ) : null}
          </Card>
        );
      })}

      <SectionTitle>{t.members}</SectionTitle>
      {members.length ? (
        members.map((person) => (
          <View key={person.user_id} style={styles.row}>
            <View style={styles.text}>
              <ThemedText type="smallBold">{person.full_name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.idEnding(person.id_ending)}
              </ThemedText>
            </View>
            <Button
              label={t.add}
              accessibilityLabel={`${t.add}: ${person.full_name}`}
              onPress={() => toggleTeam(person)}
            />
          </View>
        ))
      ) : (
        <Notice>{t.noMembers}</Notice>
      )}
    </Screen>
  );
}

function LiveClubTeam({ id }: { id: string }) {
  const back = { pathname: '/club/[id]', params: { id } } as const;
  const clubs = useClubs();
  const club = clubs.data?.find((c) => c.id === id);
  const { isAdmin } = usePortalAccess();
  const myId = useMyProfile().data?.id;
  const allowed = !!club && (club.onTeam || isAdmin);
  const people = useClubPeople(id, allowed);
  const change = useSetClubTeam(id);
  const setDepartment = useSetClubDepartment(id);
  const team = people.data?.filter((p) => p.on_team) ?? [];
  const members = people.data?.filter((p) => !p.on_team) ?? [];

  if (!allowed) {
    return (
      <Screen title={t.title} backTo={back}>
        {clubs.isPending ? <SkeletonList /> : <Notice>{strings.errors.not_club_team}</Notice>}
      </Screen>
    );
  }

  const row = (person: (typeof team)[number]) => {
    const name = person.full_name ?? t.noName;
    const label = person.on_team ? t.remove : t.add;
    return (
      <View key={person.user_id} style={styles.row}>
        <View style={styles.text}>
          <ThemedText type="smallBold">{person.user_id === myId ? t.you(name) : name}</ThemedText>
          {person.id_ending ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t.idEnding(person.id_ending)}
            </ThemedText>
          ) : null}
        </View>
        <Button
          label={label}
          accessibilityLabel={`${label}: ${name}`}
          variant={person.on_team ? 'secondary' : 'primary'}
          loading={change.isPending && change.variables?.userId === person.user_id}
          onPress={() => change.mutate({ userId: person.user_id, onTeam: !person.on_team })}
        />
      </View>
    );
  };

  return (
    <Screen title={club.name} backTo={back}>
      <ThemedText themeColor="textSecondary">{t.rule}</ThemedText>
      {people.isPending ? <SkeletonList /> : null}
      {people.error ? <Notice tone="danger">{errorMessage(people.error)}</Notice> : null}
      {change.error ? <Notice tone="danger">{errorMessage(change.error)}</Notice> : null}
      {people.data ? (
        <>
          <SectionTitle>{t.onTeam}</SectionTitle>
          <Tag label={ct.teamCount(team.length)} tone={team.length < 2 ? 'warning' : 'info'} />
          {team.length < 2 ? <Notice tone="warning">{t.needsMore}</Notice> : null}
          {team.map(row)}
          <SectionTitle>{t.members}</SectionTitle>
          {members.length ? members.map(row) : <Notice>{t.noMembers}</Notice>}
        </>
      ) : null}
      {isAdmin ? (
        <>
          <SectionTitle>{t.departmentTitle}</SectionTitle>
          {setDepartment.error ? <Notice tone="danger">{errorMessage(setDepartment.error)}</Notice> : null}
          <DepartmentPicker
            label={t.departmentHint}
            value={club.department_id}
            onChange={(departmentId) => setDepartment.mutate(departmentId)}
          />
        </>
      ) : null}
    </Screen>
  );
}

/** Who runs a club: checks sample clubs first so no invalid UUID queries reach Supabase. */
export default function ClubTeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sample = SAMPLES_ENABLED ? findSampleClub(id) : undefined;
  if (sample) return <SampleClubTeam club={sample} />;
  if (!id || id.startsWith('sample-')) {
    return (
      <Screen title={t.title} backTo="/clubs">
        <Notice>{strings.clubs.notFound}</Notice>
      </Screen>
    );
  }
  return <LiveClubTeam id={id} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  text: { flex: 1 },
});
