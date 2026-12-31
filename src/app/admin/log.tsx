import { use } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { OfficeLog } from '@/components/office/log';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { OfficeLook, useTheme } from '@/hooks/use-theme';
import { useChangeLog, type LogEntry } from '@/lib/api/admin';
import { usePortalAccess } from '@/lib/api/portal';
import { aboutLine, describe } from '@/lib/change-log';
import { formatDateTime } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.log;

function LogRow({ entry }: { entry: LogEntry }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { borderColor: theme.border }]}>
      <ThemedText type="smallBold">{t.actions[entry.action] ?? entry.action}</ThemedText>
      <ThemedText>{aboutLine(entry)}</ThemedText>
      {describe(entry).map((line) => (
        <ThemedText key={line} type="small">
          {line}
        </ThemedText>
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        {t.by(entry.actor_name ?? t.system, formatDateTime(entry.created_at))}
      </ThemedText>
    </View>
  );
}

export default function ChangeLogRoute() {
  return use(OfficeLook) ? <OfficeLog /> : <ChangeLogScreen />;
}

function ChangeLogScreen() {
  const { isSuperAdmin } = usePortalAccess();
  const log = useChangeLog(isSuperAdmin);
  const entries = log.data?.pages.flat() ?? [];

  return (
    <Screen title={t.title} backTo="/super">
      {!isSuperAdmin ? (
        <Notice>{strings.errors.not_super_admin}</Notice>
      ) : (
        <>
          <ThemedText themeColor="textSecondary">{t.hint}</ThemedText>
          {log.isPending ? <SkeletonList /> : null}
          {log.error ? <Notice tone="danger">{errorMessage(log.error)}</Notice> : null}
          {log.data && !entries.length ? <Notice>{t.empty}</Notice> : null}
          <View>
            {entries.map((entry) => (
              <LogRow key={entry.id} entry={entry} />
            ))}
          </View>
          {log.hasNextPage ? (
            <Button
              label={t.more}
              variant="secondary"
              loading={log.isFetchingNextPage}
              onPress={() => log.fetchNextPage()}
            />
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: Spacing.three, borderBottomWidth: 1, gap: 2 },
});
