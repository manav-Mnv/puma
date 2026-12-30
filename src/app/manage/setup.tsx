import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/button';
import { ManageEventSetup } from '@/components/manage-event-setup';
import { SAMPLES_ENABLED } from '@/components/sample-t50-data';
import { Notice, Screen } from '@/components/screen';
import { MaxContentWidth, ReadingWidth } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';
import { usePortalAccess } from '@/lib/api/portal';
import { strings } from '@/lib/strings';
import { t50 } from '@/lib/strings/t50';

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** T50 Event Set-up screen: preview-only until wired to T47–T49 mutations. */
export default function ManageSetupScreen() {
  const access = usePortalAccess();
  const wide = useWide();
  const params = useLocalSearchParams<{ copy?: string | string[]; draft?: string | string[] }>();
  const copy = firstParam(params.copy);
  const draft = firstParam(params.draft);

  if (!access.isStaff) {
    return (
      <Screen title={t50.setup.title} backTo="/manage">
        <Notice>{strings.portal.staffOnly}</Notice>
      </Screen>
    );
  }

  if (!SAMPLES_ENABLED) {
    return (
      <Screen title={t50.setup.title} backTo="/manage">
        <Notice tone="info">{t50.setup.previewDisabled}</Notice>
        <Button label={strings.portal.createEvent} icon="plus" onPress={() => router.push('/create')} />
      </Screen>
    );
  }

  return (
    <Screen title={t50.setup.title} backTo="/manage" width={wide ? MaxContentWidth : ReadingWidth}>
      <ManageEventSetup
        key={`${copy ?? ''}-${draft ?? ''}`}
        initialCopyId={copy}
        initialDraftId={draft}
        isAdmin={access.isAdmin}
      />
    </Screen>
  );
}
