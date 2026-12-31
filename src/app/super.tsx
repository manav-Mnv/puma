import { Platform, StyleSheet, View } from 'react-native';

import { ListRow } from '@/components/list-row';
import { SAMPLES_ENABLED } from '@/components/sample-t50-admin-data';
import { Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { usePlatformStats, usePortalAccess, type PlatformStats } from '@/lib/api/portal';
import { errorMessage, strings } from '@/lib/strings';
import { t50Admin } from '@/lib/strings/t50-admin';

const t = strings.superAdmin;
const w = t50Admin.webFirst;
const sl = t50Admin.superLinks;

/** Separate console for the Super Admin: platform-wide numbers and controls. */
export default function SuperAdminConsole() {
  const theme = useTheme();
  const wide = useWide();
  const { isSuperAdmin } = usePortalAccess();
  const stats = usePlatformStats(isSuperAdmin);
  const needsWebNotice = !wide || Platform.OS !== 'web';

  return (
    <Screen title={t.title} backTo="/manage" width={isSuperAdmin && wide ? MaxContentWidth : ReadingWidth}>
      {!isSuperAdmin ? (
        <Notice>{strings.errors.not_super_admin}</Notice>
      ) : (
        <>
          {needsWebNotice ? (
            <Notice tone="warning">
              {w.notice} {w.hint}
            </Notice>
          ) : null}
          {stats.isPending ? <SkeletonList /> : null}
          {stats.error ? <Notice tone="danger">{errorMessage(stats.error)}</Notice> : null}
          {stats.data ? (
            <View>
              {(Object.keys(t.stats) as (keyof PlatformStats)[]).map((key) => (
                <View key={key} style={[styles.stat, { borderColor: theme.border }]}>
                  <ThemedText>{t.stats[key]}</ThemedText>
                  <ThemedText type="heading" style={styles.number}>
                    {stats.data[key]}
                  </ThemedText>
                </View>
              ))}
            </View>
          ) : null}
          <SectionTitle>{sl.quickActionsTitle}</SectionTitle>
          <View>
            <ListRow
              icon="users"
              label={sl.scopedAdminsLabel}
              detail={sl.scopedAdminsDetail}
              href="/admin/roles"
            />
            <ListRow
              icon="check"
              label={sl.approvalsLabel}
              detail={sl.approvalsDetail}
              count={stats.data?.pending}
              href="/manage"
            />
            <ListRow icon="clock" label={strings.portal.changeLog} href="/admin/log" />
            {SAMPLES_ENABLED ? (
              <>
                <ListRow
                  icon="shield"
                  label={sl.sampleDossierLabel}
                  detail={sl.sampleDossierDetail}
                  href={{ pathname: '/manage/review/[id]', params: { id: 'sample-review-1' } }}
                />
                <ListRow
                  icon="download"
                  label={sl.sampleRegistrationsLabel}
                  detail={sl.sampleRegistrationsDetail}
                  href={{ pathname: '/event/[id]/registrations', params: { id: 'sample-techfest-2027' } }}
                />
              </>
            ) : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t.domains}
          </ThemedText>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stat: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
  },
  number: { fontVariant: ['tabular-nums'] },
});
