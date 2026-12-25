import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Badge } from './badge';
import { ThemedText } from './themed-text';

import { verifyUrl } from '@/constants/links';
import { Paint, Radius, Spacing, Themes } from '@/constants/theme';
import { ThemeScope } from '@/hooks/use-theme';
import type { Certificate } from '@/lib/api/certificates';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { strings } from '@/lib/strings';

const t = strings.certificate;

/** On-screen certificate: white paper with the event's badge as its seal. */
export function CertificateView({ certificate }: { certificate: Certificate }) {
  const { snapshot, serial } = certificate;

  return (
    <ThemeScope value={Themes.paper}>
      <View
        style={styles.paper}
        accessible
        accessibilityLabel={`${t.title}: ${snapshot.student_name}, ${snapshot.event_title}`}>
        <Badge badge={badgeFor(snapshot.event_title)} size={104} onWhite style={styles.seal} />
        <ThemedText type="small" style={styles.medium}>
          {t.title}
        </ThemedText>
        <ThemedText type="title">{snapshot.student_name}</ThemedText>
        {snapshot.student_id ? <ThemedText type="smallBold">{snapshot.student_id}</ThemedText> : null}
        <ThemedText style={styles.line}>
          {t.forAttending} <ThemedText style={styles.bold}>{snapshot.event_title}</ThemedText>
        </ThemedText>
        <ThemedText type="small">
          {formatEventDate(snapshot.event_starts_at)}, {snapshot.venue}
        </ThemedText>
        <View style={styles.footer}>
          <View style={styles.sign}>
            <ThemedText type="smallBold">{snapshot.issuer}</ThemedText>
            <ThemedText type="small">{t.organizer}</ThemedText>
            <ThemedText type="small">
              {strings.appName}, {strings.university}
            </ThemedText>
          </View>
          <View style={styles.qr}>
            <QRCode value={verifyUrl(serial)} size={84} backgroundColor={Paint.white} color="#000000" />
            <ThemedText style={styles.serial}>{serial}</ThemedText>
          </View>
        </View>
      </View>
    </ThemeScope>
  );
}

const styles = StyleSheet.create({
  paper: { backgroundColor: Paint.white, borderRadius: Radius.small, padding: Spacing.four, gap: Spacing.one },
  seal: { marginLeft: -6, marginBottom: Spacing.three },
  medium: { fontWeight: 500 },
  bold: { fontWeight: 700 },
  line: { marginTop: Spacing.three },
  footer: { marginTop: Spacing.four, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: Spacing.two },
  sign: { flexShrink: 1 },
  qr: { alignItems: 'center', gap: Spacing.one },
  serial: { fontSize: 11, lineHeight: 14, fontWeight: 500 },
});
