import { Redirect, router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { use, useCallback, useRef, useState } from 'react';

import { Button } from '@/components/button';
import { EventWizard } from '@/components/event-wizard';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ui } from '@/components/office/ui';
import { TabScreen } from '@/components/tab-screen';
import { MaxContentWidth, ReadingWidth } from '@/constants/theme';
import { OfficeLook } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useCanCreateEvents } from '@/lib/api/events';
import { useClubs, useMyApprovedClubs, usePortalAccess } from '@/lib/api/portal';
import { useMyProfile } from '@/lib/api/profile';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.create;

export default function CreateScreen() {
  const { isStaff } = usePortalAccess();
  const checkingRole = useMyProfile().isFetching;
  const clubs = useClubs();
  const canCreateDirect = useCanCreateEvents();
  const ledClubs = useMyApprovedClubs();
  const canCreate = canCreateDirect || ledClubs.length > 0;
  const office = use(OfficeLook);
  const wide = useWide();
  // A club's page opens this one with itself chosen; a returned or draft event opens with its id.
  const { club = '', id = '' } = useLocalSearchParams<{ club?: string; id?: string }>();
  // A new key gives an empty form, so coming back after finishing doesn't write the old event again.
  const [round, setRound] = useState(0);
  const done = useRef(false);
  // This screen's own navigation: router.setParams would change whichever screen is in front by now.
  const navigation = useNavigation<{ setParams: (params: { id?: string; club?: string }) => void }>();
  const again = useCallback(() => {
    done.current = false;
    navigation.setParams({ id: undefined, club: undefined });
    setRound((n) => n + 1);
  }, [navigation]);
  useFocusEffect(
    useCallback(
      () => () => {
        if (done.current) again();
      },
      [again],
    ),
  );

  // Students never see this page. The saved role can be old, so wait for the fresh one first.
  if (!isStaff && !checkingRole) return <Redirect href="/" />;

  const title = !office ? t.title : id ? strings.office.create.editTitle : strings.office.create.title;

  return (
    <TabScreen title={title} width={wide ? MaxContentWidth : ReadingWidth} style={office ? ui.place : undefined}>
      {!isStaff || (!canCreateDirect && clubs.isPending) ? (
        <SkeletonList />
      ) : !canCreateDirect && clubs.error && !clubs.data && !id ? (
        <>
          <Notice tone="danger">{errorMessage(clubs.error)}</Notice>
          <Button label={strings.common.retry} variant="secondary" onPress={() => void clubs.refetch()} />
        </>
      ) : !canCreate && !id ? (
        <>
          <Notice>{t.notAllowed}</Notice>
          <Button label={t.seeClubs} icon="users" onPress={() => router.push('/clubs')} />
        </>
      ) : (
        <EventWizard
          key={`${id}:${club}:${round}`}
          eventId={id || undefined}
          club={club || undefined}
          onAnother={canCreate ? again : undefined}
          onDone={() => {
            done.current = true;
          }}
        />
      )}
    </TabScreen>
  );
}
