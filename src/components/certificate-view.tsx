import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { EdgeMark } from './edge-mark';
import { ThemedText } from './themed-text';
import { WeavePattern } from './weave-pattern';

import { verifyUrl } from '@/constants/links';
import { Radius, Spacing } from '@/constants/theme';
import type { Certificate } from '@/lib/api/certificates';
import { formatEventDate } from '@/lib/datetime';
import { strings } from '@/lib/strings';

const t = strings.certificate;

/** On-screen certificate. Always light, like paper, regardless of theme. */
export function CertificateView({ certificate }: { certificate: Certificate }) {
  const { snapshot, serial } = certificate;

  return (
    <View
      style={styles.paper}
      accessible
      accessibilityLabel={`${t.title}: ${snapshot.student_name}, ${snapshot.event_title}`}>
      <WeavePattern seed={serial} cols={64} rows={8} style={styles.border} />
      <View style={styles.body}>
        <View style={styles.brand}>
          <EdgeMark size={34} />
          <ThemedText type="smallBold" style={styles.ink}>
            {strings.appName}, {strings.university}
          </ThemedText>
        </View>
        <ThemedText type="heading" style={[styles.ink, styles.title]}>
          {t.title}
        </ThemedText>
        <ThemedText type="small" style={styles.muted}>
          {t.presentedTo}
        </ThemedText>
        <ThemedText type="subtitle" style={styles.ink}>
          {snapshot.student_name}
          {snapshot.student_id ? ` (${snapshot.student_id})` : ''}
        </ThemedText>
        <ThemedText type="small" style={styles.muted}>
          {t.forAttending}
        </ThemedText>
        <ThemedText type="heading" style={styles.madder}>
          {snapshot.event_title}
        </ThemedText>
        <ThemedText type="small" style={styles.ink}>
          {formatEventDate(snapshot.event_starts_at)}, {snapshot.venue}
        </ThemedText>
        <View style={styles.footer}>
          <View style={styles.sign}>
            <ThemedText type="smallBold" style={styles.ink}>
              {snapshot.issuer}
            </ThemedText>
            <ThemedText type="small" style={styles.muted}>
              {t.organizer}
            </ThemedText>
          </View>
          <View style={styles.qr}>
            <QRCode value={verifyUrl(serial)} size={84} backgroundColor="#FFFFFF" color="#000000" />
            <ThemedText style={[styles.ink, styles.serial]}>{serial}</ThemedText>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { backgroundColor: '#FFFFFF', borderRadius: Radius.small, overflow: 'hidden', borderWidth: 1, borderColor: '#D9D6EA' },
  border: { width: '100%', aspectRatio: 8 },
  body: { padding: Spacing.four, gap: Spacing.one },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  ink: { color: '#1B1446' },
  muted: { color: '#5F5A80' },
  madder: { color: '#A8102F' },
  title: { marginTop: Spacing.three, marginBottom: Spacing.two },
  footer: { marginTop: Spacing.four, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  sign: { flexShrink: 1, borderTopWidth: 1, borderTopColor: '#1B1446', paddingTop: Spacing.one, minWidth: 130 },
  qr: { alignItems: 'center', gap: Spacing.one },
  serial: { fontSize: 11, lineHeight: 14, fontWeight: 500 },
});
