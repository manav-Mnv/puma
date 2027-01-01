import { use } from 'react';
import { StyleSheet, View } from 'react-native';

import { ListRow } from '@/components/list-row';
import { OfficeNumbers } from '@/components/office/numbers';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { OfficeLook, useTheme } from '@/hooks/use-theme';
import { usePlatformStats, usePortalAccess, type PlatformStats } from '@/lib/api/portal';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.superAdmin;

/** The staff website shows numbers by department; phones keep the Super Admin's console. */
export default function SuperScreen() {
  return use(OfficeLook) ? <OfficeNumbers /> : <SuperAdminConsole />;
}

/** Separate console for the Super Admin: platform-wide numbers and controls. */
function SuperAdminConsole() {
  const theme = useTheme();
  const { isSuperAdmin } = usePortalAccess();
  const stats = usePlatformStats(isSuperAdmin);

  return (
    <Screen title={t.title} backTo="/manage">
      {!isSuperAdmin ? (
        <Notice>{strings.errors.not_super_admin}</Notice>
      ) : (
        <>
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
          <View>
            <ListRow icon="users" label={strings.portal.roles} href="/admin/roles" />
            <ListRow icon="clock" label={strings.portal.changeLog} href="/admin/log" />
            <ListRow icon="check" label={strings.portal.queue} count={stats.data?.pending} href="/manage" />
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
