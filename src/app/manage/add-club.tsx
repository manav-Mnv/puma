import { router } from 'expo-router';
import { use, useState } from 'react';

import { Button } from '@/components/button';
import { ClubPlaceFields, useClubPlace } from '@/components/club-place';
import { OfficeClubs } from '@/components/office/clubs';
import { Notice, Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { OfficeLook } from '@/hooks/use-theme';
import { usePortalAccess } from '@/lib/api/portal';
import { useCreateClub } from '@/lib/api/roles';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.addClub;

// On the staff website this is the clubs page with the form open.
export default function AddClubRoute() {
  return use(OfficeLook) ? <OfficeClubs startAdding /> : <AddClubScreen />;
}

/** For approvers and Admins. The student has already met them in person. */
function AddClubScreen() {
  const access = usePortalAccess();
  const { isReviewer, isAD, needsDepartment, scopeError, refetchScopes } = access;
  const create = useCreateClub();
  const place = useClubPlace(access);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [lead, setLead] = useState('');
  const backTo = isAD ? '/ad' : '/clubs';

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

  return (
    <Screen title={t.title} backTo={backTo}>
      <ThemedText>{t.hint}</ThemedText>
      <TextField label={t.name} value={name} onChangeText={setName} maxLength={80} />
      <TextField label={t.description} value={description} onChangeText={setDescription} maxLength={2000} />
      <TextField label={t.lead} value={lead} onChangeText={setLead} autoCapitalize="none" autoCorrect={false} />
      <ThemedText type="small" themeColor="textSecondary">
        {t.leadHint}
      </ThemedText>
      <ClubPlaceFields place={place} />

      {create.error ? <Notice tone="danger">{errorMessage(create.error)}</Notice> : null}
      <Button
        label={t.submit}
        disabled={name.trim().length < 3 || !lead.trim() || place.missing}
        loading={create.isPending}
        onPress={() =>
          create.mutate(
            { name, description, lead, ...place.value },
            { onSuccess: (club) => router.replace({ pathname: '/club/[id]', params: { id: club.id } }) }
          )
        }
      />
    </Screen>
  );
}
