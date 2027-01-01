import { use, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { DepartmentPicker } from '@/components/department-picker';
import { OfficePeople } from '@/components/office/people';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { OfficeLook, useTheme } from '@/hooks/use-theme';
import {
  useAdminFindProfiles,
  useIsAdmin,
  useSetRole,
  useUpdateStudentId,
  type AdminProfile,
  type AppRole,
} from '@/lib/api/admin';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.admin;
// super_admin is never granted from the app (seeded by SQL only). A club team member
// becomes a host by being on the team, not here.
const ASSIGNABLE: AppRole[] = ['student', 'faculty', 'ad', 'admin'];
const ROLE_OPTIONS = ASSIGNABLE.map((value) => ({ value, label: t.roles[value] }));

function PersonRow({ person }: { person: AdminProfile }) {
  const theme = useTheme();
  const setRole = useSetRole();
  const updateId = useUpdateStudentId();
  // An approver needs a department, so nothing is saved until one is chosen.
  const [choosing, setChoosing] = useState(false);
  const [editingId, setEditingId] = useState(false);
  const [studentIdInput, setStudentIdInput] = useState(person.student_id ?? '');
  const [reason, setReason] = useState('');
  const email = person.parul_email ?? person.personal_email;
  const name = person.full_name ?? email ?? '';
  const verified = person.verification_status === 'verified';
  // After a refusal, show the role they really have, not the one that was tapped.
  const role = (setRole.isError ? null : setRole.isPending ? setRole.variables.role : setRole.data?.role) ?? person.role;
  const currentStudentId = updateId.data ? updateId.data.student_id : person.student_id;
  const departmentId = setRole.data ? setRole.data.department_id : person.department_id;
  const shown = choosing ? 'ad' : role;
  const trimmedReason = reason.trim();
  const trimmedNextId = studentIdInput.trim();
  const reasonOk = trimmedReason.length >= 3;

  function openIdEditor() {
    updateId.reset();
    setStudentIdInput(currentStudentId ?? '');
    setReason('');
    setEditingId(true);
  }

  function submitId(nextId: string | null) {
    updateId.mutate(
      { userId: person.id, studentId: nextId, reason: trimmedReason },
      {
        onSuccess: (updated) => {
          setStudentIdInput(updated.student_id ?? '');
          setReason('');
          setEditingId(false);
        },
      }
    );
  }

  // Not a Card: its colour would hide the choices.
  return (
    <View style={[styles.person, { borderColor: theme.border }]}>
      <ThemedText type="heading">{name}</ThemedText>
      <ThemedText type="small" themeColor={currentStudentId ? 'text' : 'textSecondary'}>
        {currentStudentId ?? t.noId}
      </ThemedText>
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
          {!editingId ? (
            <Button label={t.editId} variant="secondary" onPress={openIdEditor} />
          ) : (
            <View style={styles.idBox}>
              <TextField
                label={t.studentIdLabel}
                value={studentIdInput}
                onChangeText={setStudentIdInput}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              <TextField
                label={t.reasonLabel}
                hint={t.reasonHint}
                value={reason}
                onChangeText={setReason}
              />
              <View style={styles.idActions}>
                <Button
                  label={t.saveId}
                  disabled={!reasonOk || !trimmedNextId}
                  loading={updateId.isPending && updateId.variables.studentId !== null}
                  onPress={() => submitId(trimmedNextId)}
                />
                {currentStudentId ? (
                  <Button
                    label={t.freeId}
                    variant="danger"
                    disabled={!reasonOk}
                    loading={updateId.isPending && updateId.variables.studentId === null}
                    onPress={() => submitId(null)}
                  />
                ) : null}
                <Button label={t.cancelIdEdit} variant="plain" onPress={() => setEditingId(false)} />
              </View>
            </View>
          )}
        </>
      )}
      {setRole.isSuccess ? <Notice tone="success">{t.saved(name, t.roles[setRole.data.role])}</Notice> : null}
      {setRole.error ? <Notice tone="danger">{errorMessage(setRole.error)}</Notice> : null}
      {updateId.isSuccess ? (
        <Notice tone="success">{t.idSaved(name, updateId.data.student_id)}</Notice>
      ) : null}
      {updateId.error ? <Notice tone="danger">{errorMessage(updateId.error)}</Notice> : null}
    </View>
  );
}

export default function AdminRolesRoute() {
  return use(OfficeLook) ? <OfficePeople /> : <AdminRolesScreen />;
}

function AdminRolesScreen() {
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
  idBox: { gap: Spacing.two, paddingTop: Spacing.one },
  idActions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
