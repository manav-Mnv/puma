// Every change that was made, newest first. Only the Super Admin reads it.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Line, NotAllowed, Page, ui } from './ui';

import { Button } from '@/components/button';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useChangeLog, type LogEntry } from '@/lib/api/admin';
import { usePortalAccess } from '@/lib/api/portal';
import { aboutLine, describe } from '@/lib/change-log';
import { formatDateTime } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.log;
const o = strings.office.log;

/** Everything a line shows, so a search finds what is on the screen. */
function words(entry: LogEntry) {
  return {
    entry,
    what: t.actions[entry.action] ?? entry.action,
    about: aboutLine(entry),
    lines: describe(entry),
    by: entry.actor_name ?? t.system,
    when: formatDateTime(entry.created_at),
  };
}

export function OfficeLog() {
  const access = usePortalAccess();
  const log = useChangeLog(access.isSuperAdmin);
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = log;
  const failed = !!log.error;

  // A search has to see the whole log, not only the changes already on the screen.
  useEffect(() => {
    if (term && hasNextPage && !isFetchingNextPage && !failed) void fetchNextPage();
  }, [term, hasNextPage, isFetchingNextPage, failed, fetchNextPage]);

  // While the profile loads nothing is known yet.
  if (!access.role) {
    return (
      <Page title={t.title}>
        <SkeletonList rows={4} />
      </Page>
    );
  }
  if (!access.isSuperAdmin) return <NotAllowed />;

  const all = (log.data?.pages.flat() ?? []).map(words);
  const shown = term
    ? all.filter((l) => [l.what, l.about, ...l.lines, l.by, l.when].join(' ').toLowerCase().includes(term))
    : all;
  const offline = log.isPending && log.fetchStatus === 'paused';
  const searching = !!term && !!hasNextPage && !failed;

  return (
    <Page title={t.title}>
      <ThemedText themeColor="textSecondary">{t.hint}</ThemedText>
      <View style={styles.search}>
        <TextField label={o.search} hideLabel icon="search" placeholder={o.search} value={search} onChangeText={setSearch} />
      </View>
      {failed || offline ? (
        <>
          <Notice tone="danger">{offline ? strings.office.event.offline : errorMessage(log.error)}</Notice>
          <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => void log.refetch()} />
        </>
      ) : null}
      {log.isPending && !offline ? <SkeletonList rows={6} /> : null}
      <View role="list">
        {shown.map((l) => (
          <View key={l.entry.id} role="listitem">
            <Line>
              <ThemedText type="small" themeColor="textSecondary" style={styles.when}>
                {l.when}
              </ThemedText>
              <View style={ui.flex}>
                <ThemedText style={ui.bold}>{l.what}</ThemedText>
                {l.about ? <ThemedText style={ui.medium}>{l.about}</ThemedText> : null}
                {l.lines.map((line, i) => (
                  <ThemedText key={i} type="small">
                    {line}
                  </ThemedText>
                ))}
              </View>
              <ThemedText type="small" themeColor="textSecondary" style={styles.by}>
                {l.by}
              </ThemedText>
            </Line>
          </View>
        ))}
      </View>
      {searching ? (
        <View accessibilityLiveRegion="polite">
          <ThemedText themeColor="textSecondary">{o.searching}</ThemedText>
        </View>
      ) : null}
      {log.data && !all.length ? <ThemedText>{t.empty}</ThemedText> : null}
      {term && all.length && !shown.length && !searching ? <ThemedText>{o.none}</ThemedText> : null}
      {!term && hasNextPage ? (
        <Button label={t.more} variant="secondary" style={styles.left} loading={isFetchingNextPage} onPress={() => void fetchNextPage()} />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  search: { maxWidth: 520, width: '100%' },
  when: { width: 190 },
  by: { width: 180, textAlign: 'right' },
  left: { alignSelf: 'flex-start' },
});
