import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { DepartmentPicker } from '@/components/department-picker';
import { Notice, Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useAddClub, usePortalAccess } from '@/lib/api/portal';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.addClub;

/** For approvers and Admins. The student has already met them in person. */
export default function AddClubScreen() {
  const { isReviewer, isAD, isAdmin, needsDepartment } = usePortalAccess();
  const add = useAddClub();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [lead, setLead] = useState('');
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const backTo = isAD ? '/ad' : '/clubs';

  if (!isReviewer || needsDepartment) {
    return (
      <Screen title={t.title} backTo={backTo}>
        <Notice tone={isReviewer ? 'warning' : 'info'}>{isReviewer ? t.needsDepartment : t.staffOnly}</Notice>
      </Screen>
    );
  }

  return (
    <Screen title={t.title} backTo={backTo}>
      <ThemedText>{t.hint}</ThemedText>
      <TextField label={t.name} value={name} onChangeText={setName} maxLength={80} />
      <TextField label={t.description} value={description} onChangeText={setDescription} maxLength={2000} />
      <TextField label={t.lead} value={lead} onChangeText={setLead} autoCapitalize="none" autoCorrect={false} />
      <ThemedText type="small" themeColor="textSecondary">
        {t.leadHint}
      </ThemedText>
      {isAdmin ? (
        <DepartmentPicker label={t.department} value={departmentId} onChange={setDepartmentId} />
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t.ownDepartment}
        </ThemedText>
      )}
      {add.error ? <Notice tone="danger">{errorMessage(add.error)}</Notice> : null}
      <Button
        label={t.submit}
        disabled={name.trim().length < 3 || !lead.trim() || (isAdmin && !departmentId)}
        loading={add.isPending}
        onPress={() =>
          add.mutate(
            { name, description, lead, departmentId: departmentId ?? undefined },
            { onSuccess: (club) => router.replace({ pathname: '/club/[id]', params: { id: club.id } }) }
          )
        }
      />
    </Screen>
  );
}
