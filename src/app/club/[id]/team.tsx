import { useLocalSearchParams } from 'expo-router';
import { use } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { DepartmentPicker } from '@/components/department-picker';
import { OfficeClub } from '@/components/office/club';
import { Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { OfficeLook } from '@/hooks/use-theme';
import { useClubPeople, useClubs, usePortalAccess, useSetClubDepartment, useSetClubTeam } from '@/lib/api/portal';
import { useMyProfile } from '@/lib/api/profile';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.team;

/** Who runs a club. The team changes itself; an Admin can hand the club to new people. */
// On the staff website the team is part of the club's page.
export default function ClubTeamRoute() {
  return use(OfficeLook) ? <OfficeClub /> : <ClubTeamScreen />;
}

function ClubTeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1 },
});
