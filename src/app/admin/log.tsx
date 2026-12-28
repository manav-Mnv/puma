import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useChangeLog, type LogEntry } from '@/lib/api/admin';
import { usePortalAccess } from '@/lib/api/portal';
import { formatDateTime } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.log;
const roles: Record<string, string> = strings.admin.roles;
type Change = { from?: string; to?: string };

/** What changed, one line for each thing. */
export function describe(entry: LogEntry): string[] {
  const d = entry.details as Record<string, unknown>;
  const lines: string[] = [];
  if (entry.action === 'role_changed') {
    lines.push(t.change(roles[String(d.from)] ?? '', roles[String(d.to)] ?? ''));
    if (d.department) lines.push(String(d.department));
  } else if (entry.action === 'student_id_changed') {
    lines.push(d.freed ? t.freedId : t.updatedId(String(d.from_ending ?? ''), String(d.to_ending ?? '')));
  } else if (entry.action === 'club_department_changed') {
    lines.push(t.change(String(d.from ?? t.none), String(d.to ?? t.none)));
  } else if (entry.action === 'event_edited') {
    for (const [field, label] of Object.entries(t.fields)) {
      const change = d[field] as Change | true | undefined;
      if (change === true) lines.push(label);
      else if (change) {
        const show = (v = '') => (field.endsWith('_at') ? formatDateTime(v) : v);
        lines.push(`${label}: ${t.change(show(change.from), show(change.to))}`);
      }
    }
  }
  if (d.remarks) lines.push(String(d.remarks));
  return lines;
}

function LogRow({ entry }: { entry: LogEntry }) {
  const theme = useTheme();
  const aboutPerson = [
    'role_changed',
    'student_id_changed',
    'team_added',
    'team_removed',
    'helper_added',
    'helper_removed',
  ].includes(entry.action);
  const about = [aboutPerson ? (entry.person_name ?? t.deleted) : null, entry.subject].filter(Boolean).join(', ');
  return (
    <View style={[styles.row, { borderColor: theme.border }]}>
      <ThemedText type="smallBold">{t.actions[entry.action] ?? entry.action}</ThemedText>
      <ThemedText>{about}</ThemedText>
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

export default function ChangeLogScreen() {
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
