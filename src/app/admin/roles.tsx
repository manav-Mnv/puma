import { useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { DepartmentPicker } from '@/components/department-picker';
import {
  SAMPLE_ADMIN_CANDIDATES,
  SAMPLE_BATCH_STUDENTS,
  SAMPLE_DEPARTMENTS,
  SAMPLE_INSTITUTES,
  SAMPLE_SCOPED_ADMINS,
  type SampleBatchStudent,
  type SampleScopedAdmin,
} from '@/components/sample-t50-admin-data';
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
import { useInstitutes } from '@/lib/api/profile';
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

function ScopedAdminsPreview() {
  const theme = useTheme();
  const nextAdminIdRef = useRef(1);
  const institutes = useInstitutes();
  const departments = useDepartments();
  const [admins, setAdmins] = useState<SampleScopedAdmin[]>(SAMPLE_SCOPED_ADMINS);
  const [candidateId, setCandidateId] = useState<string>(SAMPLE_ADMIN_CANDIDATES[0].id);
  const [scopeType, setScopeType] = useState<'institute' | 'department'>('institute');
  const [instituteId, setInstituteId] = useState<number | null>(null);
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const liveInstitutes = (institutes.data ?? []).filter((i) => !i.is_other);
  const instituteOptions: readonly { id: number; name: string }[] = institutes.isPending
    ? []
    : liveInstitutes.length > 0
      ? liveInstitutes
      : SAMPLE_INSTITUTES;
  const departmentOptions: readonly { id: number; label: string }[] = departments.isPending
    ? []
    : departments.data && departments.data.length > 0
      ? departments.data
      : SAMPLE_DEPARTMENTS;

  const selectedCandidate =
    SAMPLE_ADMIN_CANDIDATES.find((c) => c.id === candidateId) ?? SAMPLE_ADMIN_CANDIDATES[0];

  const selectedScopeLabel =
    scopeType === 'institute'
      ? instituteOptions.find((i) => i.id === instituteId)?.name
      : departmentOptions.find((d) => d.id === departmentId)?.label;

  const isDuplicateGrant =
    !!selectedCandidate &&
    admins.some(
      (a) =>
        a.email === selectedCandidate.email &&
        a.scopeType === scopeType &&
        (scopeType === 'institute' ? a.instituteId === instituteId : a.departmentId === departmentId)
    );

  const canGrant = !!selectedCandidate && !!selectedScopeLabel && !isDuplicateGrant;

  function handleScopeTypeChange(next: 'institute' | 'department') {
    setScopeType(next);
    if (next === 'institute') {
      setDepartmentId(null);
    } else {
      setInstituteId(null);
    }
  }

  function handleGrant() {
    if (!selectedCandidate || !selectedScopeLabel) return;
    if (isDuplicateGrant) {
      setStatusNotice(s.duplicateNotice(selectedCandidate.name, selectedScopeLabel));
      return;
    }
    const nextAdmin: SampleScopedAdmin = {
      id: `sa-${nextAdminIdRef.current++}`,
      name: selectedCandidate.name,
      email: selectedCandidate.email,
      misId: selectedCandidate.misId,
      scopeType,
      instituteId: scopeType === 'institute' ? instituteId : null,
      departmentId: scopeType === 'department' ? departmentId : null,
      scopeLabel: selectedScopeLabel,
      grantedAt: formatDateTime(new Date().toISOString()),
    };
    setAdmins((prev) => [nextAdmin, ...prev]);
    setStatusNotice(s.grantedNotice(selectedCandidate.name, selectedScopeLabel));
    setInstituteId(null);
    setDepartmentId(null);
  }

  function handleRevoke(admin: SampleScopedAdmin) {
    setAdmins((prev) => prev.filter((item) => item.id !== admin.id));
    setStatusNotice(s.revokedNotice(admin.name, admin.scopeLabel));
  }

  return (
    <Card>
      <Tag label={w.sampleBadge} />
      <SectionTitle>{s.title}</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        {s.hint}
      </ThemedText>

      <ChipGroup
        label={s.candidateLabel}
        options={SAMPLE_ADMIN_CANDIDATES.map((c) => ({
          value: c.id,
          label: `${c.name} (${c.misId})`,
        }))}
        value={candidateId}
        onChange={setCandidateId}
      />

      <ChipGroup
        label={s.scopeTypeLabel}
        options={[
          { value: 'institute', label: s.scopeTypes.institute },
          { value: 'department', label: s.scopeTypes.department },
        ]}
        value={scopeType}
        onChange={handleScopeTypeChange}
      />

      {scopeType === 'institute' ? (
        <ChipGroup
          label={s.chooseInstitute}
          options={instituteOptions.map((i) => ({ value: i.id, label: i.name }))}
          value={instituteId}
          onChange={(next) => {
            setInstituteId(next);
            setDepartmentId(null);
          }}
        />
      ) : (
        <ChipGroup
          label={s.chooseDepartment}
          options={departmentOptions.map((d) => ({ value: d.id, label: d.label }))}
          value={departmentId}
          onChange={(next) => {
            setDepartmentId(next);
            setInstituteId(null);
          }}
        />
      )}

      <Button label={s.grantButton} disabled={!canGrant} onPress={handleGrant} />

      {statusNotice ? <Notice tone="success">{statusNotice}</Notice> : null}

      <ThemedText type="smallBold">{s.activeTitle}</ThemedText>
      {!admins.length ? <Notice>{s.empty}</Notice> : null}
      {admins.map((admin) => (
        <View key={admin.id} style={[styles.scopedRow, { borderColor: theme.border }]}>
          <View style={styles.flex}>
            <Tag label={s.scopeTag[admin.scopeType]} />
            <ThemedText type="smallBold">{admin.name}</ThemedText>
            <ThemedText type="small">{admin.scopeLabel}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {admin.misId} · {admin.email} · {admin.grantedAt}
            </ThemedText>
          </View>
          <Button
            label={s.revoke}
            accessibilityLabel={s.revokeFor(admin.name)}
            variant="danger"
            onPress={() => handleRevoke(admin)}
          />
        </View>
      ))}
    </Card>
  );
}

function BatchCorrectionPreview() {
  const theme = useTheme();
  const [students, setStudents] = useState<SampleBatchStudent[]>(SAMPLE_BATCH_STUDENTS);
  const [selectedId, setSelectedId] = useState<string>(SAMPLE_BATCH_STUDENTS[0].id);
  const [targetBatch, setTargetBatch] = useState<number>(SAMPLE_BATCH_STUDENTS[0].currentBatchYear - 1);
  const [reason, setReason] = useState('');
  const [logs, setLogs] = useState<
    { id: string; summary: string; when: string }[]
  >([]);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const selected = students.find((st) => st.id === selectedId) ?? students[0];
  const batchYears = [2021, 2022, 2023, 2024, 2025, 2026, 2027];
  const trimmedReason = reason.trim();
  const canSubmit = trimmedReason.length >= 3 && targetBatch !== selected.currentBatchYear;

  function handleSelectStudent(nextId: string) {
    setSelectedId(nextId);
    const nextStudent = students.find((st) => st.id === nextId);
    if (nextStudent) {
      setTargetBatch(nextStudent.currentBatchYear - 1);
    }
    setSavedNotice(null);
  }

  function handleSaveBatch() {
    if (!canSubmit) return;
    const fromBatch = selected.currentBatchYear;
    setStudents((prev) =>
      prev.map((st) => (st.id === selected.id ? { ...st, currentBatchYear: targetBatch } : st))
    );
    const message = b.savedNotice(selected.fullName, fromBatch, targetBatch, trimmedReason);
    setSavedNotice(message);
    setLogs((prev) => [
      { id: `${Date.now()}-${prev.length}`, summary: message, when: formatDateTime(new Date().toISOString()) },
      ...prev,
    ]);
    setReason('');
  }

  return (
    <Card>
      <Tag label={w.sampleBadge} />
      <SectionTitle>{b.title}</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        {b.hint}
      </ThemedText>

      <ChipGroup
        label={b.studentLabel}
        options={students.map((st) => ({
          value: st.id,
          label: `${st.fullName} · ${st.studentId}`,
        }))}
        value={selected.id}
        onChange={handleSelectStudent}
      />

      <ThemedText type="smallBold">
        {b.studentSummary(
          selected.programme,
          selected.programmeLengthYears,
          selected.currentBatchYear,
          selected.department
        )}
      </ThemedText>

      <ChipGroup
        label={b.batchYearLabel}
        options={batchYears.map((yr) => ({ value: yr, label: String(yr) }))}
        value={targetBatch}
        onChange={setTargetBatch}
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

      <Button label={b.submit} disabled={!canSubmit} onPress={handleSaveBatch} />

      {savedNotice ? <Notice tone="success">{savedNotice}</Notice> : null}

      {logs.length ? (
        <View style={styles.logBox}>
          <ThemedText type="smallBold">{b.logTitle}</ThemedText>
          {logs.map((entry) => (
            <View key={entry.id} style={[styles.logRow, { borderColor: theme.border }]}>
              <ThemedText type="small">{entry.summary}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {entry.when}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : null}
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
                <ScopedAdminsPreview />
              </View>
            ) : null}
            <View style={styles.flex}>
              <BatchCorrectionPreview />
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
  logBox: { gap: Spacing.one, paddingTop: Spacing.one },
  logRow: { gap: 2, paddingTop: Spacing.one, borderTopWidth: 1 },
});
