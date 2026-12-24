import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { QrCamera } from '@/components/qr-camera';
import { Screen } from '@/components/screen';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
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
  // Camera fires many events per second for the same code; only handle one at a time.
  const busy = useRef(false);

  function finish(next: Outcome) {
    buzz(next.kind === 'error' ? 'error' : next.result.status === 'ok' ? 'success' : 'warning');
    setOutcome(next);
  }

  function submit(code: string) {
    if (busy.current) return;
    busy.current = true;
    checkIn.mutate(code, {
      onSuccess: (result) => finish({ kind: 'result', result }),
      onError: (error) => finish({ kind: 'error', message: errorMessage(error) }),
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
    <Screen title={t.title} backTo={{ pathname: '/event/[id]', params: { id } }}>
      <View style={styles.row}>
        <ThemedText themeColor="textSecondary" style={styles.flex}>
          {event.data?.title}
        </ThemedText>
        <ThemedText type="heading" accessibilityLiveRegion="polite">
          {count.error ? errorMessage(count.error) : t.checkedInCount(count.data ?? 0)}
        </ThemedText>
      </View>

      {outcome ? (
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

/** Large and unmistakable: read at arm's length, in a queue, in the dark. */
function OutcomeCard({ outcome, onNext }: { outcome: Outcome; onNext: () => void }) {
  const theme = useTheme();
  const look =
    outcome.kind === 'error'
      ? { title: `✕ ${outcome.message}`, back: theme.dangerSoft, ink: theme.danger }
      : outcome.result.status === 'ok'
        ? { title: `✓ ${t.ok}`, back: theme.successSoft, ink: theme.success }
        : { title: `⚠ ${t.already}`, back: theme.warningSoft, ink: theme.warning };

  return (
    <View style={[styles.outcome, { backgroundColor: look.back }]} accessibilityRole="alert">
      <ThemedText type="subtitle" style={{ color: look.ink }}>
        {look.title}
      </ThemedText>
      {outcome.kind === 'result' ? (
        <View style={styles.person}>
          <ThemedText type="heading">{outcome.result.full_name}</ThemedText>
          <ThemedText>{outcome.result.student_id}</ThemedText>
          {outcome.result.verification_status === 'unverified' ? <Tag label={t.unverifiedTag} tone="warning" /> : null}
        </View>
      ) : null}
      <Button label={t.next} onPress={onNext} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  outcome: { padding: Spacing.four, borderRadius: Radius.surface, gap: Spacing.four },
  person: { gap: Spacing.one },
});
