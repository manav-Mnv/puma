import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { BackButton, Notice } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { WeavePattern } from '@/components/weave-pattern';
import { checkinUrl } from '@/constants/links';
import { Radius, Spacing } from '@/constants/theme';
import { useEvent } from '@/lib/api/events';
import { useCheckedInCount, useCheckinCode } from '@/lib/api/tickets';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.display;

/** Mode B: put this on the projector; students scan it with their own phones. */
export default function CheckinDisplay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width, height } = useWindowDimensions();
  const wide = width >= 900;
  const event = useEvent(id);
  const { query: code, rotate } = useCheckinCode(id);
  const count = useCheckedInCount(id);
  const size = Math.max(220, wide ? Math.min(height - 200, width * 0.42, 720) : Math.min(width - 80, 420));

  return (
    <View style={styles.stage}>
      <WeavePattern seed={id} cols={8} rows={64} style={styles.selvedge} />
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={[styles.scroll, wide && styles.scrollWide]}>
          <View style={[styles.words, wide && styles.flex]}>
            <BackButton backTo="/manage" />
            <ThemedText type={wide ? 'title' : 'subtitle'} accessibilityRole="header" style={styles.white}>
              {t.title}
            </ThemedText>
            <ThemedText type="heading" style={styles.gold}>
              {event.data?.title}
            </ThemedText>
            <ThemedText style={styles.soft}>{t.hint}</ThemedText>
            <ThemedText style={[styles.white, styles.count]} accessibilityLiveRegion="polite">
              {strings.scan.checkedInCount(count.data ?? 0)}
            </ThemedText>
            <Button label={t.rotate} variant="secondary" loading={rotate.isPending} onPress={() => rotate.mutate()} />
            {rotate.error ? <Notice tone="danger">{errorMessage(rotate.error)}</Notice> : null}
          </View>
          {code.isPending ? <ActivityIndicator color="#FFFFFF" /> : null}
          {code.error ? <Notice tone="danger">{errorMessage(code.error)}</Notice> : null}
          {code.data ? (
            <View style={styles.qr} accessible accessibilityLabel={t.title}>
              <QRCode value={checkinUrl(id, code.data)} size={size} backgroundColor="#FFFFFF" color="#000000" />
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// Always dark, whatever the device theme: a bright page washes out a projector.
const styles = StyleSheet.create({
  flex: { flex: 1 },
  stage: { flex: 1, flexDirection: 'row', backgroundColor: '#1B1446' },
  selvedge: { width: 28, height: '100%' },
  scroll: { flexGrow: 1, padding: Spacing.three, gap: Spacing.four, alignItems: 'center', justifyContent: 'center' },
  scrollWide: { flexDirection: 'row', padding: Spacing.six },
  words: { gap: Spacing.three, alignSelf: 'stretch', justifyContent: 'center' },
  white: { color: '#FFFFFF' },
  soft: { color: '#CFC9F0' },
  gold: { color: '#F5B301' },
  count: { fontSize: 40, lineHeight: 46, fontWeight: 800, fontVariant: ['tabular-nums'] },
  qr: { padding: Spacing.four, backgroundColor: '#FFFFFF', borderRadius: Radius.surface },
});
