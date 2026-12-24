import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { WeavePattern } from '@/components/weave-pattern';
import { Radius, Spacing } from '@/constants/theme';
import { useMyCertificates } from '@/lib/api/certificates';
import { formatEventDate } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.certificate;

export default function CertificatesScreen() {
  const certificates = useMyCertificates();

  return (
    <Screen title={t.myCertificates}>
      {certificates.isPending ? <SkeletonList cover /> : null}
      {certificates.error ? <Notice tone="danger">{errorMessage(certificates.error)}</Notice> : null}
      {certificates.data && !certificates.data.length ? <Notice>{t.none}</Notice> : null}
      {certificates.data?.map((c) => (
        <Link key={c.id} href={{ pathname: '/certificates/[serial]', params: { serial: c.serial } }} asChild>
          <Pressable accessibilityRole="link" style={styles.row}>
            <WeavePattern seed={c.serial} cols={16} rows={16} style={styles.cloth} />
            <View style={styles.text}>
              <ThemedText type="heading">{c.snapshot.event_title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {formatEventDate(c.snapshot.event_starts_at)}
              </ThemedText>
            </View>
            <Icon name="next" size={18} themeColor="textSecondary" />
          </Pressable>
        </Link>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  cloth: { width: 72, height: 72, borderRadius: Radius.control },
  text: { flex: 1, gap: 2 },
});
