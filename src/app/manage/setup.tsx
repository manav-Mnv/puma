import { useLocalSearchParams } from 'expo-router';

import { ManageEventSetup } from '@/components/manage-event-setup';
import { Notice, Screen } from '@/components/screen';
import { MaxContentWidth, ReadingWidth } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';
import { usePortalAccess } from '@/lib/api/portal';
import { strings } from '@/lib/strings';
import { t50 } from '@/lib/strings/t50';

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** T50 Event Set-up screen: Create/Copy Draft, 6 setup tabs, and Approval simulation. */
export default function ManageSetupScreen() {
  const access = usePortalAccess();
  const wide = useWide();
  const params = useLocalSearchParams<{ copy?: string | string[]; draft?: string | string[]; role?: string | string[] }>();
  const copy = firstParam(params.copy);
  const draft = firstParam(params.draft);
  const role = firstParam(params.role);

  if (!access.isStaff) {
    return (
      <Screen title={t50.setup.title} backTo="/manage">
        <Notice>{strings.portal.staffOnly}</Notice>
      </Screen>
    );
  }

  return (
    <Screen title={t50.setup.title} backTo="/manage" width={wide ? MaxContentWidth : ReadingWidth}>
      <ManageEventSetup
        key={`${copy ?? ''}-${draft ?? ''}-${role ?? ''}`}
        initialCopyId={copy}
        initialDraftId={draft}
        initialRole={role}
        isAdmin={access.isAdmin}
      />
    </Screen>
  );
}
