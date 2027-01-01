import { useState } from 'react';
import { View } from 'react-native';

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
  // 'university' is a department with no institute; null is not chosen yet.
  const [place, setPlace] = useState<number | 'university' | null>(null);
  const [name, setName] = useState('');
  const [added, setAdded] = useState<string | null>(null);

  const close = () => {
    setPlace(null);
    setName('');
    setAdding(false);
  };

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
      {added ? (
        <View accessibilityLiveRegion="polite">
          <Notice tone="success">{t.added(added)}</Notice>
        </View>
      ) : null}
      {adding ? (
        <>
          {/* Only with the whole list: a department put in the wrong place cannot be moved. */}
          {institutes.data ? (
            <ChipGroup<number | 'university'>
              label={t.where}
              options={[
                { value: 'university', label: t.underUniversity },
                ...institutes.data.map((i) => ({ value: i.id, label: i.name })),
              ]}
              value={place}
              onChange={setPlace}
            />
          ) : institutes.error ? (
            <>
              <Notice tone="danger">{errorMessage(institutes.error)}</Notice>
              <Button label={strings.common.retry} variant="secondary" onPress={() => void institutes.refetch()} />
            </>
          ) : null}
          <TextField label={t.departmentName} value={name} onChangeText={setName} maxLength={80} />
          {add.error ? <Notice tone="danger">{errorMessage(add.error)}</Notice> : null}
          <Button
            label={t.save}
            disabled={place === null || name.trim().length < 2}
            loading={add.isPending}
            onPress={() => {
              if (place === null) return;
              add.mutate(
                { instituteId: place === 'university' ? null : place, name },
                {
                  // Not chosen for them: on the club page a choice moves the club at once.
                  onSuccess: (department) => {
                    setAdded(department.name);
                    close();
                  },
                }
              );
            }}
          />
          <Button label={strings.office.team.cancel} variant="plain" disabled={add.isPending} onPress={close} />
        </>
      ) : (
        <Button
          label={t.addDepartment}
          icon="plus"
          variant="secondary"
          onPress={() => {
            add.reset();
            setAdded(null);
            setAdding(true);
          }}
        />
      )}
    </>
  );
}
