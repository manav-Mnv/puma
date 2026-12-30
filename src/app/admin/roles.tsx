import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { DepartmentPicker } from '@/components/department-picker';
import { Card, Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import {
  useAdminFindProfiles,
  useDepartments,
  useIsAdmin,
  useSetRole,
  useUpdateStudentId,
  type AdminProfile,
  type AppRole,
} from '@/lib/api/admin';
import { usePortalAccess } from '@/lib/api/portal';
import { useAdminSetBatch, useInstitutes } from '@/lib/api/profile';
import { useGrantAdmin, useListAdmins, useRevokeAdmin } from '@/lib/api/roles';
import { formatDateTime } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';
import { t50Admin } from '@/lib/strings/t50-admin';

const t = strings.admin;
const w = t50Admin.webFirst;
const s = t50Admin.scopedAdmins;
const b = t50Admin.batchCorrection;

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

function ScopedAdminsSection() {
  const theme = useTheme();
  const institutes = useInstitutes();
  const departments = useDepartments();
  const admins = useListAdmins(true);
  const grant = useGrantAdmin();
  const revoke = useRevokeAdmin();

  const [staffQuery, setStaffQuery] = useState('');
  const candidates = useAdminFindProfiles(staffQuery);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [scopeType, setScopeType] = useState<'institute' | 'department'>('institute');
  const [instituteId, setInstituteId] = useState<number | null>(null);
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);

  const instituteOptions = (institutes.data ?? []).filter((i) => !i.is_other);
  const departmentOptions = departments.data ?? [];
  const selectedCandidate = (candidates.data ?? []).find((c) => c.id === selectedUserId) ?? null;
  const selectedScopeLabel =
    scopeType === 'institute'
      ? instituteOptions.find((i) => i.id === instituteId)?.name
      : departmentOptions.find((d) => d.id === departmentId)?.label;

  const canGrant =
    !!selectedCandidate &&
    (scopeType === 'institute' ? instituteId != null : departmentId != null);

  function handleGrant() {
    if (!selectedCandidate || !canGrant) return;
    setLastAction(null);
    const label = selectedScopeLabel ?? '';
    const candidateName = selectedCandidate.full_name ?? selectedCandidate.parul_email ?? selectedCandidate.id;
    const args =
      scopeType === 'institute'
        ? { userId: selectedCandidate.id, instituteId: instituteId! }
        : { userId: selectedCandidate.id, departmentId: departmentId! };
    grant.mutate(args, {
      onSuccess: () => {
        setLastAction(s.grantedNotice(candidateName, label));
        setInstituteId(null);
        setDepartmentId(null);
      },
    });
  }

  return (
    <Card>
      <SectionTitle>{s.title}</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        {s.hint}
      </ThemedText>

      <TextField
        label={s.candidateSearchLabel}
        icon="search"
        value={staffQuery}
        onChangeText={(next) => {
          setStaffQuery(next);
          setSelectedUserId(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
      />

      {staffQuery.trim().length >= 3 ? (
        candidates.isPending ? (
          <SkeletonList rows={2} />
        ) : candidates.error ? (
          <Notice tone="danger">{errorMessage(candidates.error)}</Notice>
        ) : candidates.data?.length ? (
          <ChipGroup
            label={s.candidateLabel}
            options={candidates.data.map((c) => ({
              value: c.id,
              label: c.full_name ?? c.parul_email ?? c.personal_email ?? c.id,
            }))}
            value={selectedUserId}
            onChange={setSelectedUserId}
          />
        ) : (
          <Notice>{s.noCandidates}</Notice>
        )
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t.hint}
        </ThemedText>
      )}

      <ChipGroup
        label={s.scopeTypeLabel}
        options={[
          { value: 'institute', label: s.scopeTypes.institute },
          { value: 'department', label: s.scopeTypes.department },
        ]}
        value={scopeType}
        onChange={(next) => {
          setScopeType(next);
          setInstituteId(null);
          setDepartmentId(null);
        }}
      />

      {scopeType === 'institute' ? (
        <ChipGroup
          label={s.chooseInstitute}
          options={instituteOptions.map((i) => ({ value: i.id, label: i.name }))}
          value={instituteId}
          onChange={setInstituteId}
        />
      ) : (
        <ChipGroup
          label={s.chooseDepartment}
          options={departmentOptions.map((d) => ({ value: d.id, label: d.label }))}
          value={departmentId}
          onChange={setDepartmentId}
        />
      )}

      {grant.error ? <Notice tone="danger">{errorMessage(grant.error)}</Notice> : null}
      {revoke.error ? <Notice tone="danger">{errorMessage(revoke.error)}</Notice> : null}
      {lastAction ? <Notice tone="success">{lastAction}</Notice> : null}

      <Button label={s.grantButton} disabled={!canGrant} loading={grant.isPending} onPress={handleGrant} />

      <ThemedText type="smallBold">{s.activeTitle}</ThemedText>
      {admins.isPending ? <SkeletonList rows={2} /> : null}
      {admins.error ? <Notice tone="danger">{errorMessage(admins.error)}</Notice> : null}
      {admins.data && !admins.data.length ? <Notice>{s.empty}</Notice> : null}
      {admins.data?.map((admin) => {
        const displayName = admin.full_name ?? admin.parul_email ?? admin.user_id;
        return (
          <View key={admin.scope_id} style={[styles.scopedRow, { borderColor: theme.border }]}>
            <View style={styles.flex}>
              <Tag label={admin.institute_id != null ? s.scopeTag.institute : s.scopeTag.department} />
              <ThemedText type="smallBold">{displayName}</ThemedText>
              <ThemedText type="small">{admin.scope_name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {admin.parul_email ?? ''} · {formatDateTime(admin.created_at)}
              </ThemedText>
            </View>
            <Button
              label={s.revoke}
              accessibilityLabel={s.revokeFor(displayName)}
              variant="danger"
              loading={revoke.isPending && revoke.variables === admin.scope_id}
              onPress={() => {
                setLastAction(null);
                revoke.mutate(admin.scope_id, {
                  onSuccess: () => setLastAction(s.revokedNotice(displayName, admin.scope_name)),
                });
              }}
            />
          </View>
        );
      })}
    </Card>
  );
}

function BatchCorrectionSection() {
  const [studentQuery, setStudentQuery] = useState('');
  const students = useAdminFindProfiles(studentQuery);
  const setBatch = useAdminSetBatch();
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [batchText, setBatchText] = useState('');
  const [reason, setReason] = useState('');
  const [lastSaved, setLastSaved] = useState<string | null>(null);

  const selected = (students.data ?? []).find((st) => st.id === selectedUserId) ?? null;
  const parsedBatch = Number(batchText.trim());
  const batchValid = Number.isInteger(parsedBatch) && parsedBatch >= 2000 && parsedBatch <= 2099;
  const trimmedReason = reason.trim();
  const canSubmit = !!selected && batchValid && trimmedReason.length >= 3;

  function handleSaveBatch() {
    if (!selected || !canSubmit) return;
    setLastSaved(null);
    const name = selected.full_name ?? selected.student_id ?? selected.id;
    setBatch.mutate(
      { userId: selected.id, batch: parsedBatch, reason: trimmedReason },
      {
        onSuccess: () => {
          setLastSaved(b.savedNotice(name, parsedBatch, trimmedReason));
          setReason('');
        },
      },
    );
  }

  return (
    <Card>
      <SectionTitle>{b.title}</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        {b.hint}
      </ThemedText>

      <TextField
        label={b.studentSearchLabel}
        icon="search"
        value={studentQuery}
        onChangeText={(next) => {
          setStudentQuery(next);
          setSelectedUserId(null);
          setLastSaved(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
      />

      {studentQuery.trim().length >= 3 ? (
        students.isPending ? (
          <SkeletonList rows={2} />
        ) : students.error ? (
          <Notice tone="danger">{errorMessage(students.error)}</Notice>
        ) : students.data?.length ? (
          <ChipGroup
            label={b.studentLabel}
            options={students.data.map((st) => ({
              value: st.id,
              label: `${st.full_name ?? st.parul_email ?? st.id}${st.student_id ? ` · ${st.student_id}` : ''}`,
            }))}
            value={selectedUserId}
            onChange={(next) => {
              setSelectedUserId(next);
              setLastSaved(null);
            }}
          />
        ) : (
          <Notice>{b.noStudents}</Notice>
        )
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t.hint}
        </ThemedText>
      )}

      <TextField
        label={b.batchInputLabel}
        value={batchText}
        onChangeText={setBatchText}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={4}
      />

      <ChipGroup<string>
        label={b.presetsLabel}
        options={b.presets.map((p) => ({ value: p, label: p }))}
        value={b.presets.includes(reason as (typeof b.presets)[number]) ? reason : null}
        onChange={setReason}
      />

      <TextField
        label={b.reasonLabel}
        hint={b.reasonHint}
        value={reason}
        onChangeText={setReason}
      />

      {setBatch.error ? <Notice tone="danger">{errorMessage(setBatch.error)}</Notice> : null}
      {lastSaved ? <Notice tone="success">{lastSaved}</Notice> : null}

      <Button label={b.submit} disabled={!canSubmit} loading={setBatch.isPending} onPress={handleSaveBatch} />
    </Card>
  );
}

export default function AdminRolesScreen() {
  const isAdmin = useIsAdmin();
  const access = usePortalAccess();
  const wide = useWide();
  const [query, setQuery] = useState('');
  const results = useAdminFindProfiles(query);
  const needsWebNotice = !wide || Platform.OS !== 'web';

  return (
    <Screen title={t.title} width={isAdmin && wide ? MaxContentWidth : ReadingWidth}>
      {!isAdmin ? (
        <Notice>{strings.errors.not_allowed_to_set_role}</Notice>
      ) : (
        <>
          {needsWebNotice ? (
            <Notice tone="warning">
              {w.notice} {w.hint}
            </Notice>
          ) : null}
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

          <View style={wide ? styles.previewGrid : styles.previewStack}>
            {access.isSuperAdmin ? (
              <View style={styles.flex}>
                <ScopedAdminsSection />
              </View>
            ) : null}
            <View style={styles.flex}>
              <BatchCorrectionSection />
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: Spacing.one },
  person: { gap: Spacing.two, paddingVertical: Spacing.three, borderBottomWidth: 1 },
  idBox: { gap: Spacing.two, paddingTop: Spacing.one },
  idActions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  previewGrid: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three, marginTop: Spacing.three },
  previewStack: { gap: Spacing.three, marginTop: Spacing.three },
  scopedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderTopWidth: 1,
  },
});
