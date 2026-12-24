import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EdgeMark, LoomLoader } from '@/components/edge-mark';
import { Notice } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WeavePattern } from '@/components/weave-pattern';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useVerifyCertificate } from '@/lib/api/certificates';
import { formatEventDate } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.certificate;

/** Public page (no sign-in): opened by scanning the QR printed on a certificate. */
export default function VerifyScreen() {
  const { serial } = useLocalSearchParams<{ serial: string }>();
  const theme = useTheme();
  const verification = useVerifyCertificate(serial);
  const data = verification.data;

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.brand}>
            <EdgeMark size={40} />
            <ThemedText type="heading">
              {strings.appName}, {strings.university}
            </ThemedText>
          </View>
          {verification.isPending ? (
            <View style={styles.center}>
              <LoomLoader />
            </View>
          ) : null}
          {verification.error ? <Notice tone="danger">{errorMessage(verification.error)}</Notice> : null}
          {data ? (
            <View
              accessibilityRole="alert"
              style={[styles.result, { backgroundColor: data.valid ? theme.successSoft : theme.dangerSoft }]}>
              {/* The same cloth is printed on the certificate, so the two can be compared by eye. */}
              {data.valid ? <WeavePattern seed={data.serial} cols={64} rows={8} style={styles.cloth} /> : null}
              <View style={styles.text}>
                <ThemedText type="subtitle" themeColor={data.valid ? 'success' : 'danger'}>
                  {data.valid ? t.valid : t.invalid}
                </ThemedText>
                {data.valid ? (
                  <>
                    <ThemedText type="heading">{data.student_name}</ThemedText>
                    <ThemedText>
                      {t.forAttending} {data.event_title}
                    </ThemedText>
                    <ThemedText type="small">
                      {t.heldBy(formatEventDate(data.event_starts_at), data.issuer)}
                    </ThemedText>
                    <ThemedText type="small">{t.issuedOn(formatEventDate(data.issued_at))}</ThemedText>
                    <ThemedText type="small">{t.compare}</ThemedText>
                  </>
                ) : (
                  <ThemedText type="small">{t.checkId}</ThemedText>
                )}
                <ThemedText type="code">{serial}</ThemedText>
              </View>
            </View>
          ) : null}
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
    padding: Spacing.three,
    gap: Spacing.four,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  center: { alignItems: 'center' },
  result: { borderRadius: Radius.surface, overflow: 'hidden' },
  cloth: { width: '100%', aspectRatio: 8 },
  text: { padding: Spacing.four, gap: Spacing.two },
});
