import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Motion } from '@/components/motion';
import { ScanInput } from '@/components/scan-input';
import { Notice, Screen } from '@/components/screen';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { Paint, Spacing } from '@/constants/theme';
import { useScanner, type ScanOutcome } from '@/hooks/use-scanner';
import { useEvent } from '@/lib/api/events';
import { useCheckedInCount } from '@/lib/api/tickets';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.scan;

export default function ScanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const event = useEvent(id);
  const count = useCheckedInCount(id);
  const scanner = useScanner(id);
  const { outcome, next } = scanner;
  const accessLost = scanner.revoked || (count.error instanceof Error && count.error.message === 'not_event_organizer');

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
        <ScanInput scanner={scanner} />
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
const lookOf = (outcome: ScanOutcome) =>
  outcome.kind === 'error' ? 'no' : outcome.result.status === 'ok' ? 'yes' : 'day';

/** Large and unmistakable: read at arm's length, in a queue, in the dark. */
function OutcomeCard({ outcome, onNext }: { outcome: ScanOutcome; onNext: () => void }) {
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
