import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useMyCertificates } from '@/lib/api/certificates';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.certificate;

export default function CertificatesScreen() {
  const certificates = useMyCertificates();

  return (
    <Screen title={t.myCertificates}>
      {certificates.isPending ? <SkeletonList cover /> : null}
      {certificates.error ? <Notice tone="danger">{errorMessage(certificates.error)}</Notice> : null}
      {certificates.data && !certificates.data.length ? <EmptyState title={t.none} body={t.noneBody} /> : null}
      {certificates.data?.map((c) => (
        <Link key={c.id} href={{ pathname: '/certificates/[serial]', params: { serial: c.serial } }} asChild>
          <Pressable accessibilityRole="link" style={styles.row}>
            <Badge badge={badgeFor(c.snapshot.event_title)} size={68} />
            <View style={styles.text}>
              <ThemedText type="heading">{c.snapshot.event_title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {formatEventDate(c.snapshot.event_starts_at)}
              </ThemedText>
            </View>
            <Icon name="next" size={20} />
          </Pressable>
        </Link>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: 2 },
});
