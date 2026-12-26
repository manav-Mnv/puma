import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { EventForm } from '@/components/event-form';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TabScreen } from '@/components/tab-screen';
import { useCanCreateEvents, useCreateEvent } from '@/lib/api/events';
import { useClubs, useMyApprovedClubs, usePortalAccess } from '@/lib/api/portal';
import { useMyProfile } from '@/lib/api/profile';
import { strings } from '@/lib/strings';

const t = strings.create;

export default function CreateScreen() {
  const { isStaff } = usePortalAccess();
  const checkingRole = useMyProfile().isFetching;
  const clubsLoading = useClubs().isPending;
  const canCreateDirect = useCanCreateEvents();
  const ledClubs = useMyApprovedClubs();
  const canCreate = canCreateDirect || ledClubs.length > 0;
  const [clubId, setClubId] = useState('');
  // Club Leads must host as one of their clubs; staff may also host as themselves.
  const hostClub = clubId || (!canCreateDirect ? (ledClubs[0]?.id ?? '') : '');
  const create = useCreateEvent();
  // A new key gives an empty form after publishing, so coming back doesn't repost.
  const [formKey, setFormKey] = useState(0);

  // Students never see this page. The saved role can be old, so wait for the fresh one first.
  if (!isStaff && !checkingRole) return <Redirect href="/" />;

  return (
    <TabScreen title={t.title}>
      {!isStaff || (!canCreateDirect && clubsLoading) ? (
        <SkeletonList />
      ) : !canCreate ? (
        <>
          <Notice>{t.notAllowed}</Notice>
          <Button label={t.startClub} icon="users" onPress={() => router.push('/clubs')} />
        </>
      ) : (
        <EventForm
          key={formKey}
          submitLabel={hostClub ? t.submitForApproval : t.submit}
          pending={create.isPending}
          error={create.error}
          onSubmit={(input) =>
            create.mutate(
              { ...input, club_id: hostClub || undefined },
              {
                onSuccess: (event) => {
                  setFormKey((k) => k + 1);
                  router.push({ pathname: '/event/[id]', params: { id: event.id } });
                },
              }
            )
          }>
          {ledClubs.length ? (
            <ChipGroup
              label={strings.clubs.hostClub}
              options={[
                ...(canCreateDirect ? [{ value: '', label: t.hostMyself }] : []),
                ...ledClubs.map((c) => ({ value: c.id, label: c.name })),
              ]}
              value={hostClub}
              onChange={setClubId}
            />
          ) : null}
          {hostClub ? <Notice>{strings.clubs.pendingNote}</Notice> : null}
        </EventForm>
      )}
    </TabScreen>
  );
}
