// Checking people in from the staff website. Only the name and a badge are shown, never contacts.
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Panel, ui } from './ui';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ScanInput } from '@/components/scan-input';
import { Notice } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Paint } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useScanner, type ScanOutcome } from '@/hooks/use-scanner';
import { useTheme } from '@/hooks/use-theme';
import { useEventDayCounts, useEventDays } from '@/lib/api/days';
import type { FeedEvent } from '@/lib/api/events';
import { useCheckedInCount } from '@/lib/api/tickets';
import { formatDateTime, formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.door;
/** The database opens check-in this long before a day starts and closes it this long after. */
const GRACE = 2 * 60 * 60 * 1000;

export function Door({ event: e, runs }: { event: FeedEvent; runs: boolean }) {
  const id = e.id!;
  const now = useNow();
  const days = useEventDays(id).data;
  const counts = useEventDayCounts(id);
  const total = useCheckedInCount(id);
  const scanner = useScanner(id);
  const [camera, setCamera] = useState(false);

  const spans = days?.length ? days : [{ day_no: 1, starts_at: e.starts_at!, ends_at: e.ends_at! }];
  const within = (extra: number) =>
    spans.filter((d) => now >= Date.parse(d.starts_at) - extra && now <= Date.parse(d.ends_at) + extra).at(-1);
  // The day the server counts a scan for: the one running now, else the latest within the two hours.
  const open = within(0) ?? within(GRACE);
  const coming = spans.find((d) => Date.parse(d.starts_at) - GRACE > now);
  const arrived = open ? counts.data?.find((d) => d.day_no === open.day_no)?.checked_in : total.data;
  const failed = open ? counts : total;
  const lost = scanner.revoked || (failed.error instanceof Error && failed.error.message === 'not_event_organizer');
  const today = !open ? null : spans.length > 1 ? `${t.day(open.day_no, spans.length)}, ${formatEventDate(open.starts_at)}` : formatEventDate(open.starts_at);

  // The server is the one that refuses; these words only say what to expect.
  const note =
    e.status === 'completed'
      ? t.over
      : e.status !== 'published'
        ? t.notOpen
        : open
          ? null
          : coming
            ? t.notToday(formatDateTime(coming.starts_at))
            : t.closed;

  return (
    <Panel>
      <View style={ui.row}>
        <View style={ui.flex}>
          <ThemedText type="subtitle">{t.title}</ThemedText>
          <ThemedText themeColor="textSecondary">{t.body}</ThemedText>
        </View>
        {runs && e.status === 'published' ? (
          <Button label={t.screen} variant="secondary" onPress={() => router.push(`/event/${id}/display` as Href)} />
        ) : null}
      </View>
      <View style={ui.wrap} accessibilityLiveRegion="polite">
        {today ? <ThemedText style={ui.bold}>{today}</ThemedText> : null}
        {arrived === undefined ? null : <ThemedText style={ui.medium}>{t.arrived(arrived)}</ThemedText>}
      </View>
      {failed.error && !lost ? (
        <>
          <Notice tone="danger">{errorMessage(failed.error)}</Notice>
          <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => void failed.refetch()} />
        </>
      ) : null}
      {note ? <Notice>{note}</Notice> : null}
      {scanner.paused ? <Notice tone="danger">{strings.office.event.offline}</Notice> : null}
      {lost ? (
        <Notice tone="danger">{strings.scan.helperRemoved}</Notice>
      ) : e.status !== 'published' ? null : scanner.outcome ? (
        <Result outcome={scanner.outcome} onNext={scanner.next} />
      ) : (
        <View style={styles.scan}>
          <Button
            label={camera ? t.close : t.open}
            icon={camera ? undefined : 'scan'}
            variant={camera ? 'plain' : 'primary'}
            style={styles.left}
            onPress={() => setCamera(!camera)}
          />
          <ScanInput scanner={scanner} camera={camera} />
        </View>
      )}
    </Panel>
  );
}

function Result({ outcome, onNext }: { outcome: ScanOutcome; onNext: () => void }) {
  const theme = useTheme();
  const person = outcome.kind === 'result' ? outcome.result : null;
  const wrong = outcome.kind === 'error' && ['wrong_event', 'ticket_not_found', 'not_ticket'].includes(outcome.code);
  const name = person ? (person.full_name ?? strings.office.event.noName) : null;
  const already = person?.status === 'already';
  const title = name ?? (wrong ? t.wrong : t.failed);
  const body = outcome.kind === 'error' ? (wrong ? t.wrongBody : outcome.message) : already ? t.already : t.ok;
  // Yellow is light in both looks, so its words stay dark.
  const ink = already ? { color: Paint.ink } : null;
  return (
    <View
      accessibilityRole="alert"
      style={[styles.result, { backgroundColor: already ? Paint.yellow : person ? theme.successSoft : theme.dangerSoft }]}>
      {name ? <Badge badge={badgeFor(name, 'person')} size={110} onWhite /> : null}
      <View style={ui.flex}>
        <ThemedText type="title" style={ink}>
          {title}
        </ThemedText>
        <ThemedText style={[ui.medium, ink]}>{body}</ThemedText>
      </View>
      <Button label={t.next} onPress={onNext} />
    </View>
  );
}

const styles = StyleSheet.create({
  left: { alignSelf: 'flex-start' },
  scan: { gap: 12, maxWidth: 420, width: '100%' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 24, borderRadius: 24, padding: 24 },
});
