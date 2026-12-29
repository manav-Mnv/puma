import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Motion } from '@/components/motion';
import { QrCamera } from '@/components/qr-camera';
import { Notice, Screen } from '@/components/screen';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Paint, Spacing } from '@/constants/theme';
import { useEvent } from '@/lib/api/events';
import { useCheckedInCount, useCheckIn, type ScanResult } from '@/lib/api/tickets';
import { buzz } from '@/lib/haptics';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.scan;
const TICKET_PREFIX = 'edge:ticket:';

type Outcome = { kind: 'result'; result: ScanResult } | { kind: 'error'; message: string };

export default function ScanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const event = useEvent(id);
  const count = useCheckedInCount(id);
  const checkIn = useCheckIn(id);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [revoked, setRevoked] = useState(false);
  // Camera fires many events per second for the same code; only handle one at a time.
  const busy = useRef(false);
  const accessLost = revoked || (count.error instanceof Error && count.error.message === 'not_event_organizer');

  function finish(next: Outcome) {
    buzz(next.kind === 'error' ? 'error' : next.result.status === 'ok' ? 'success' : 'warning');
    setOutcome(next);
  }

  function submit(code: string) {
    if (busy.current) return;
    busy.current = true;
    checkIn.mutate(code, {
      onSuccess: (result) => finish({ kind: 'result', result }),
      onError: (error) => {
        if (error instanceof Error && error.message === 'not_event_organizer') {
          setRevoked(true);
          buzz('error');
          return;
        }
        finish({ kind: 'error', message: errorMessage(error) });
      },
    });
  }

  function onCode(data: string) {
    if (busy.current || outcome) return;
    if (data.toLowerCase().startsWith(TICKET_PREFIX)) return submit(data);
    busy.current = true;
    finish({ kind: 'error', message: t.notTicket });
  }

  function next() {
    setOutcome(null);
    setManualCode('');
    busy.current = false;
  }

  return (
    <Screen
      title={outcome ? '' : t.title}
      look={outcome ? lookOf(outcome) : 'camera'}
      backTo={{ pathname: '/event/[id]', params: { id } }}>
      <View style={styles.row}>
        <ThemedText themeColor="textSecondary" style={styles.flex}>
          {event.data?.title}
        </ThemedText>
        <ThemedText type="heading" accessibilityLiveRegion="polite">
          {count.error ? errorMessage(count.error) : t.checkedInCount(count.data ?? 0)}
        </ThemedText>
      </View>

      {accessLost ? (
        <Notice tone="danger">{t.helperRemoved}</Notice>
      ) : outcome ? (
        <OutcomeCard outcome={outcome} onNext={next} />
      ) : (
        <>
          <QrCamera reason={t.permissionNeeded} onCode={onCode} />
          <TextField
            label={t.manualLabel}
            value={manualCode}
            onChangeText={setManualCode}
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={() => manualCode.trim() && submit(manualCode.trim())}
          />
          <Button
            label={t.manualSubmit}
            variant="secondary"
            disabled={!manualCode.trim()}
            loading={checkIn.isPending}
            onPress={() => submit(manualCode.trim())}
          />
        </>
      )}
    </Screen>
  );
}

const FACE = {
  yes: { shape: 'flower', fill: Paint.white, ink: '#007A45', glyph: 'smile' },
  day: { shape: 'dot', fill: Paint.ink, ink: Paint.yellow, glyph: 'eye' },
  no: { shape: 'burst', fill: Paint.white, ink: '#B8230C', glyph: 'cross' },
} as const;

/** Colour of the whole screen after a scan: green in, yellow already in, red no. */
const lookOf = (outcome: Outcome) =>
  outcome.kind === 'error' ? 'no' : outcome.result.status === 'ok' ? 'yes' : 'day';

/** Large and unmistakable: read at arm's length, in a queue, in the dark. */
function OutcomeCard({ outcome, onNext }: { outcome: Outcome; onNext: () => void }) {
  const title =
    outcome.kind === 'error' ? `✕ ${outcome.message}` : outcome.result.status === 'ok' ? `✓ ${t.ok}` : `⚠ ${t.already}`;

  return (
    <View style={styles.outcome} accessibilityRole="alert">
      <Motion kind="pop" style={styles.face}>
        <Badge badge={FACE[lookOf(outcome)]} size={150} />
      </Motion>
      {outcome.kind === 'result' ? (
        <View style={styles.person}>
          <ThemedText type="title">{outcome.result.full_name}</ThemedText>
          <ThemedText type="heading">{outcome.result.student_id}</ThemedText>
        </View>
      ) : null}
      <ThemedText type="subtitle">{title}</ThemedText>
      {outcome.kind === 'result' && outcome.result.verification_status === 'unverified' ? (
        <Tag label={t.unverifiedTag} tone="warning" />
      ) : null}
      <Button label={t.next} onPress={onNext} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  outcome: { gap: Spacing.three },
  face: { alignSelf: 'flex-start' },
  person: { gap: Spacing.one },
});
