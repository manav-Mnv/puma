import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/badge';
import { Motion } from '@/components/motion';
import { EdgeLoader } from '@/components/pile';
import { Notice } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Paint, Spacing } from '@/constants/theme';
import { useVerifyCertificate } from '@/lib/api/certificates';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.certificate;
const FAKE = { shape: 'burst', fill: Paint.red, ink: Paint.ink, glyph: 'cross' } as const;

/** Public page (no sign-in): opened by scanning the QR printed on a certificate. */
export default function VerifyScreen() {
  const { serial } = useLocalSearchParams<{ serial: string }>();
  const verification = useVerifyCertificate(serial);
  const data = verification.data;

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll}>
          {verification.isPending ? (
            <View style={styles.center}>
              <EdgeLoader />
            </View>
          ) : null}
          {verification.error ? <Notice tone="danger">{errorMessage(verification.error)}</Notice> : null}
          {data ? (
            <View accessibilityRole="alert" style={styles.result}>
              {/* The same badge is printed on the certificate, so the two can be compared by eye. */}
              <Motion kind="pop">
                <Badge badge={data.valid ? badgeFor(data.event_title) : FAKE} size={176} />
              </Motion>
              <ThemedText type="title" accessibilityRole="header">
                {data.valid ? t.valid : t.invalid}
              </ThemedText>
              <ThemedText>{data.valid ? t.validBody : t.invalidBody}</ThemedText>
              {data.valid ? (
                <>
                  <ThemedText type="heading">{data.student_name}</ThemedText>
                  <ThemedText>
                    {t.forAttending} <ThemedText style={styles.bold}>{data.event_title}</ThemedText>
                  </ThemedText>
                  <ThemedText type="small">{t.heldBy(formatEventDate(data.event_starts_at), data.issuer)}</ThemedText>
                  <ThemedText type="small">{t.issuedOn(formatEventDate(data.issued_at))}</ThemedText>
                  <ThemedText type="small">{t.compare}</ThemedText>
                </>
              ) : (
                <ThemedText type="small">{t.checkId}</ThemedText>
              )}
              <ThemedText type="code">{serial}</ThemedText>
            </View>
          ) : null}
          <ThemedText type="smallBold">
            {strings.appName}, {strings.university}
          </ThemedText>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.four,
  },
  center: { alignItems: 'center' },
  result: { gap: Spacing.two, alignItems: 'flex-start' },
  bold: { fontWeight: 700 },
});
