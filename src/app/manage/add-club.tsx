import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { DepartmentPicker } from '@/components/department-picker';
import { Notice, Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useWide } from '@/hooks/use-wide';
import { useDepartments } from '@/lib/api/admin';
import { usePortalAccess } from '@/lib/api/portal';
import { useInstitutes } from '@/lib/api/profile';
import { useCreateClub } from '@/lib/api/roles';
import { errorMessage, strings } from '@/lib/strings';
import { t50Admin } from '@/lib/strings/t50-admin';

const t = strings.addClub;
const w = t50Admin.webFirst;

type ScopeKind = 'department' | 'institute';

/** For approvers and Admins. The student has already met them in person. */
export default function AddClubScreen() {
  const wide = useWide();
  const access = usePortalAccess();
  const { isReviewer, isAD, isAdmin, needsDepartment, scopeError, refetchScopes } = access;
  const departmentIds = access.departmentIds ?? (access.departmentId != null ? [access.departmentId] : []);
  const instituteIds = access.instituteIds ?? [];
  const create = useCreateClub();
  const departments = useDepartments();
  const institutes = useInstitutes();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [lead, setLead] = useState('');
  const [scopeChoice, setScopeChoice] = useState<ScopeKind | null>(null);
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [instituteId, setInstituteId] = useState<number | null>(null);
  const backTo = isAD ? '/ad' : '/clubs';
  const needsWebNotice = !wide || Platform.OS !== 'web';

  const canPickDepartment = isAdmin || departmentIds.length > 0;
  const canPickInstitute = isAdmin || instituteIds.length > 0;
  const scope: ScopeKind =
    scopeChoice && (scopeChoice === 'department' ? canPickDepartment : canPickInstitute)
      ? scopeChoice
      : canPickDepartment
        ? 'department'
        : 'institute';

  const allowedDepartments = isAdmin
    ? (departments.data ?? [])
    : (departments.data ?? []).filter((d) => departmentIds.includes(d.id));
  const allowedInstitutes = isAdmin
    ? (institutes.data ?? []).filter((i) => !i.is_other)
    : (institutes.data ?? []).filter((i) => instituteIds.includes(i.id));

  const resolvedDepartmentId =
    scope === 'department'
      ? departmentId ?? (!isAdmin && departmentIds.length === 1 ? departmentIds[0] : null)
      : null;
  const resolvedInstituteId =
    scope === 'institute'
      ? instituteId ?? (!isAdmin && instituteIds.length === 1 ? instituteIds[0] : null)
      : null;

  if (scopeError) {
    return (
      <Screen title={t.title} backTo={backTo}>
        <Notice tone="danger">{errorMessage(scopeError)}</Notice>
        <Button label={strings.common.retry} variant="secondary" onPress={() => void refetchScopes?.()} />
      </Screen>
    );
  }

  if (!isReviewer || needsDepartment) {
    return (
      <Screen title={t.title} backTo={backTo}>
        <Notice tone={isReviewer ? 'warning' : 'info'}>{isReviewer ? t.needsDepartment : t.staffOnly}</Notice>
      </Screen>
    );
  }

  const missingScope =
    scope === 'department' ? resolvedDepartmentId == null : resolvedInstituteId == null;

  return (
    <Screen title={t.title} backTo={backTo}>
      {needsWebNotice ? (
        <Notice tone="warning">
          {w.notice} {w.hint}
        </Notice>
      ) : null}
      <ThemedText>{t.hint}</ThemedText>
      <TextField label={t.name} value={name} onChangeText={setName} maxLength={80} />
      <TextField label={t.description} value={description} onChangeText={setDescription} maxLength={2000} />
      <TextField label={t.lead} value={lead} onChangeText={setLead} autoCapitalize="none" autoCorrect={false} />
      <ThemedText type="small" themeColor="textSecondary">
        {t.leadHint}
      </ThemedText>

      {canPickDepartment && canPickInstitute ? (
        <ChipGroup
          label={t.scope}
          options={[
            { value: 'department' as ScopeKind, label: t.scopeDepartment },
            { value: 'institute' as ScopeKind, label: t.scopeInstitute },
          ]}
          value={scope}
          onChange={setScopeChoice}
        />
      ) : null}

      {scope === 'department' ? (
        isAdmin ? (
          <DepartmentPicker label={t.department} value={resolvedDepartmentId} onChange={setDepartmentId} />
        ) : departmentIds.length > 1 ? (
          <ChipGroup
            label={t.department}
            options={
              allowedDepartments.length
                ? allowedDepartments.map((d) => ({ value: d.id, label: d.label }))
                : departmentIds.map((id) => ({ value: id, label: `${t.department} ${id}` }))
            }
            value={resolvedDepartmentId}
            onChange={setDepartmentId}
          />
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            {t.ownDepartment}
          </ThemedText>
        )
      ) : isAdmin || instituteIds.length > 1 ? (
        <ChipGroup
          label={t.institute}
          options={
            allowedInstitutes.length
              ? allowedInstitutes.map((i) => ({ value: i.id, label: i.name }))
              : instituteIds.map((id) => ({ value: id, label: `${t.institute} ${id}` }))
          }
          value={resolvedInstituteId}
          onChange={setInstituteId}
        />
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t.ownInstitute}
        </ThemedText>
      )}

      {create.error ? <Notice tone="danger">{errorMessage(create.error)}</Notice> : null}
      <Button
        label={t.submit}
        disabled={name.trim().length < 3 || !lead.trim() || missingScope}
        loading={create.isPending}
        onPress={() =>
          create.mutate(
            scope === 'institute'
              ? { name, description, lead, institute_id: resolvedInstituteId, department_id: null }
              : { name, description, lead, department_id: resolvedDepartmentId, institute_id: null },
            { onSuccess: (club) => router.replace({ pathname: '/club/[id]', params: { id: club.id } }) }
          )
        }
      />
    </Screen>
  );
}
