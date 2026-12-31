// Where a new club goes: a department or an institute that this approver looks after.
import { useState } from 'react';

import { ChipGroup } from '@/components/chip-group';
import { DepartmentPicker } from '@/components/department-picker';
import { ThemedText } from '@/components/themed-text';
import { useDepartments } from '@/lib/api/admin';
import type { usePortalAccess } from '@/lib/api/portal';
import { useInstitutes } from '@/lib/api/profile';
import { strings } from '@/lib/strings';

const t = strings.addClub;

type ScopeKind = 'department' | 'institute';

export function useClubPlace(access: ReturnType<typeof usePortalAccess>) {
  const { isAdmin } = access;
  const departmentIds = access.departmentIds ?? (access.departmentId != null ? [access.departmentId] : []);
  const instituteIds = access.instituteIds ?? [];
  const departments = useDepartments();
  const institutes = useInstitutes();
  const [scopeChoice, setScopeChoice] = useState<ScopeKind | null>(null);
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [instituteId, setInstituteId] = useState<number | null>(null);

  const canPickDepartment = !!isAdmin || departmentIds.length > 0;
  const canPickInstitute = !!isAdmin || instituteIds.length > 0;
  const scope: ScopeKind =
    scopeChoice && (scopeChoice === 'department' ? canPickDepartment : canPickInstitute)
      ? scopeChoice
      : canPickDepartment
        ? 'department'
        : 'institute';

  // An approver with one place of their own has nothing to choose.
  const department =
    scope === 'department' ? departmentId ?? (!isAdmin && departmentIds.length === 1 ? departmentIds[0] : null) : null;
  const institute =
    scope === 'institute' ? instituteId ?? (!isAdmin && instituteIds.length === 1 ? instituteIds[0] : null) : null;

  return {
    isAdmin: !!isAdmin,
    scope,
    setScopeChoice,
    canChooseScope: canPickDepartment && canPickInstitute,
    departmentIds,
    instituteIds,
    allowedDepartments: (departments.data ?? []).filter((d) => isAdmin || departmentIds.includes(d.id)),
    allowedInstitutes: (institutes.data ?? []).filter((i) => isAdmin || instituteIds.includes(i.id)),
    setDepartmentId,
    setInstituteId,
    value: { department_id: department, institute_id: institute },
    missing: department == null && institute == null,
  };
}

export function ClubPlaceFields({ place }: { place: ReturnType<typeof useClubPlace> }) {
  const { isAdmin, scope, departmentIds, instituteIds, allowedDepartments, allowedInstitutes } = place;
  return (
    <>
      {place.canChooseScope ? (
        <ChipGroup
          label={t.scope}
          options={[
            { value: 'department' as ScopeKind, label: t.scopeDepartment },
            { value: 'institute' as ScopeKind, label: t.scopeInstitute },
          ]}
          value={scope}
          onChange={place.setScopeChoice}
        />
      ) : null}

      {scope === 'department' ? (
        isAdmin ? (
          <DepartmentPicker label={t.department} value={place.value.department_id} onChange={place.setDepartmentId} />
        ) : departmentIds.length > 1 ? (
          <ChipGroup
            label={t.department}
            options={
              allowedDepartments.length
                ? allowedDepartments.map((d) => ({ value: d.id, label: d.label }))
                : departmentIds.map((id) => ({ value: id, label: `${t.department} ${id}` }))
            }
            value={place.value.department_id}
            onChange={place.setDepartmentId}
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
          value={place.value.institute_id}
          onChange={place.setInstituteId}
        />
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t.ownInstitute}
        </ThemedText>
      )}
    </>
  );
}
