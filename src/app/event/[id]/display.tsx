import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Pile } from '@/components/pile';
import { BackButton, Notice } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { checkinUrl } from '@/constants/links';
import { Paint, Radius, Spacing, Wide } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useEvent } from '@/lib/api/events';
import { useCheckedInCount, useCheckinCode } from '@/lib/api/tickets';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.display;
/** More than this would hide the words. The number keeps counting. */
const PILE_MAX = 40;

/** Mode B: put this on the projector; students scan it with their own phones. */
export default function CheckinDisplay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width, height } = useWindowDimensions();
  const wide = width >= Wide;
  const event = useEvent(id);
  const theme = useTheme();
  const { query: code, rotate } = useCheckinCode(id);
  const count = useCheckedInCount(id).data ?? 0;
  const size = Math.max(220, wide ? Math.min(height - 180, width * 0.4, 720) : Math.min(width - 88, 420));

  return (
    <View style={[styles.stage, { backgroundColor: theme.background }]}>
      {/* One badge falls for everyone who checks in. Faces only: no names on a big screen. */}
      {wide ? (
        <Pile
          style={StyleSheet.absoluteFill}
          items={Array.from({ length: Math.min(count, PILE_MAX) }, (_, i) => ({
            badge: badgeFor(`${id} ${i}`, 'person'),
            size: 76 + ((i * 7) % 4) * 6,
          }))}
        />
      ) : null}
      <SafeAreaView style={styles.through}>
        <ScrollView style={styles.through} contentContainerStyle={[styles.scroll, wide && styles.scrollWide]}>
          {code.isPending ? <ActivityIndicator color={theme.text} /> : null}
          {code.error ? <Notice tone="danger">{errorMessage(code.error)}</Notice> : null}
          {code.data ? (
            <View style={styles.qr} accessible accessibilityLabel={t.title}>
              <QRCode value={checkinUrl(id, code.data)} size={size} backgroundColor={Paint.white} color="#000000" />
            </View>
          ) : null}
          <View style={[styles.words, wide && styles.wordsWide]}>
            <BackButton backTo="/manage" />
            <ThemedText type="title" accessibilityRole="header" style={wide ? styles.giant : null}>
              {t.title}
            </ThemedText>
            <ThemedText type={wide ? 'subtitle' : 'heading'}>{event.data?.title}</ThemedText>
            <ThemedText style={wide ? styles.hintWide : null}>{t.hint}</ThemedText>
            <ThemedText style={styles.count} accessibilityLiveRegion="polite">
              {strings.scan.checkedInCount(count)}
            </ThemedText>
            <Button label={t.rotate} variant="secondary" loading={rotate.isPending} onPress={() => rotate.mutate()} />
            {rotate.error ? <Notice tone="danger">{errorMessage(rotate.error)}</Notice> : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  through: { flex: 1, pointerEvents: 'box-none' },
  stage: { flex: 1 },
  scroll: { flexGrow: 1, padding: 20, gap: Spacing.four, alignItems: 'center', pointerEvents: 'box-none' },
  scrollWide: { flexDirection: 'row', alignItems: 'flex-start', padding: 48, gap: 56 },
  words: { gap: Spacing.three, alignSelf: 'stretch', alignItems: 'flex-start', pointerEvents: 'box-none' },
  wordsWide: { flex: 1 },
  giant: { fontSize: 80, lineHeight: 74, letterSpacing: -4 },
  hintWide: { fontSize: 22, lineHeight: 30, fontWeight: 500 },
  count: { fontSize: 44, lineHeight: 48, fontWeight: 900, letterSpacing: -1.8, fontVariant: ['tabular-nums'] },
  qr: { padding: Spacing.four, backgroundColor: Paint.white, borderRadius: Radius.surface },
});
