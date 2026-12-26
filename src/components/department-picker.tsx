import { useState } from 'react';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { Notice } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useAddDepartment, useDepartments } from '@/lib/api/admin';
import { useInstitutes } from '@/lib/api/profile';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.admin;

type DepartmentPickerProps = { label: string; value: number | null; onChange: (id: number) => void };

/** For Admins: choose a department, or add one that is missing. */
export function DepartmentPicker({ label, value, onChange }: DepartmentPickerProps) {
  const departments = useDepartments();
  const institutes = useInstitutes();
  const add = useAddDepartment();
  const [adding, setAdding] = useState(false);
  const [instituteId, setInstituteId] = useState<number | null>(null);
  const [name, setName] = useState('');

  return (
    <>
      {departments.error ? <Notice tone="danger">{errorMessage(departments.error)}</Notice> : null}
      {departments.data?.length ? (
        <ChipGroup
          label={label}
          options={departments.data.map((d) => ({ value: d.id, label: d.label }))}
          value={value}
          onChange={onChange}
        />
      ) : departments.data ? (
        <Notice>{t.noDepartments}</Notice>
      ) : null}
      {adding ? (
        <>
          <ChipGroup
            label={t.institute}
            options={(institutes.data ?? []).map((i) => ({ value: i.id, label: i.name }))}
            value={instituteId}
            onChange={setInstituteId}
          />
          <TextField label={t.departmentName} value={name} onChangeText={setName} maxLength={80} />
          {add.error ? <Notice tone="danger">{errorMessage(add.error)}</Notice> : null}
          <Button
            label={t.save}
            disabled={!instituteId || name.trim().length < 2}
            loading={add.isPending}
            onPress={() =>
              add.mutate(
                { instituteId: instituteId!, name },
                {
                  onSuccess: () => {
                    setName('');
                    setAdding(false);
                  },
                }
              )
            }
          />
        </>
      ) : (
        <Button label={t.addDepartment} icon="plus" variant="secondary" onPress={() => setAdding(true)} />
      )}
    </>
  );
}
