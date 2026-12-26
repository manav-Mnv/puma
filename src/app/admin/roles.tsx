import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChipGroup } from '@/components/chip-group';
import { DepartmentPicker } from '@/components/department-picker';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAdminFindProfiles, useIsAdmin, useSetRole, type AdminProfile, type AppRole } from '@/lib/api/admin';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.admin;
// super_admin is never granted from the app (seeded by SQL only). A club team member
// becomes a host by being on the team, not here.
const ASSIGNABLE: AppRole[] = ['student', 'faculty', 'ad', 'admin'];
const ROLE_OPTIONS = ASSIGNABLE.map((value) => ({ value, label: t.roles[value] }));

function PersonRow({ person }: { person: AdminProfile }) {
  const theme = useTheme();
  const setRole = useSetRole();
  // An approver needs a department, so nothing is saved until one is chosen.
  const [choosing, setChoosing] = useState(false);
  const email = person.parul_email ?? person.personal_email;
  const name = person.full_name ?? email ?? '';
  const verified = person.verification_status === 'verified';
  // After a refusal, show the role they really have, not the one that was tapped.
  const role = (setRole.isError ? null : setRole.isPending ? setRole.variables.role : setRole.data?.role) ?? person.role;
  const departmentId = setRole.data ? setRole.data.department_id : person.department_id;
  const shown = choosing ? 'ad' : role;

  // Not a Card: its colour would hide the choices.
  return (
    <View style={[styles.person, { borderColor: theme.border }]}>
      <ThemedText type="heading">{name}</ThemedText>
      {person.student_id ? <ThemedText type="small">{person.student_id}</ThemedText> : null}
      <ThemedText type="small" themeColor="textSecondary">
        {email}
      </ThemedText>
      <Tag
        label={verified ? strings.profile.verified : strings.profile.unverified}
        tone={verified ? 'success' : 'warning'}
      />
      {person.role === 'super_admin' ? (
        <ThemedText type="smallBold">{t.roles.super_admin}</ThemedText>
      ) : (
        <>
          <ChipGroup
            label={t.roleLabel}
            options={ROLE_OPTIONS}
            value={shown}
            onChange={(next) => {
              setChoosing(next === 'ad');
              if (next !== 'ad') setRole.mutate({ userId: person.id, role: next });
            }}
          />
          {shown === 'club_lead' ? <ThemedText type="small">{t.teamNote}</ThemedText> : null}
          {shown === 'ad' ? (
            <DepartmentPicker
              label={t.chooseDepartment}
              value={role === 'ad' ? departmentId : null}
              onChange={(next) =>
                setRole.mutate(
                  { userId: person.id, role: 'ad', departmentId: next },
                  { onSuccess: () => setChoosing(false) }
                )
              }
            />
          ) : null}
        </>
      )}
      {setRole.isSuccess ? <Notice tone="success">{t.saved(name, t.roles[setRole.data.role])}</Notice> : null}
      {setRole.error ? <Notice tone="danger">{errorMessage(setRole.error)}</Notice> : null}
    </View>
  );
}

export default function AdminRolesScreen() {
  const isAdmin = useIsAdmin();
  const [query, setQuery] = useState('');
  const results = useAdminFindProfiles(query);

  return (
    <Screen title={t.title}>
      {!isAdmin ? (
        <Notice>{strings.errors.not_allowed_to_set_role}</Notice>
      ) : (
        <>
          <TextField
            label={t.searchLabel}
            icon="search"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {query.trim().length < 3 ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t.hint}
            </ThemedText>
          ) : results.isPending ? (
            <SkeletonList />
          ) : results.error ? (
            <Notice tone="danger">{errorMessage(results.error)}</Notice>
          ) : results.data?.length ? (
            results.data.map((person) => <PersonRow key={person.id} person={person} />)
          ) : (
            <Notice>{t.noResults}</Notice>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  person: { gap: Spacing.two, paddingVertical: Spacing.three, borderBottomWidth: 1 },
});
