import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { Card, Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WeavePattern } from '@/components/weave-pattern';
import { BottomTabInset, Radius, ReadingWidth, Spacing } from '@/constants/theme';
import { useSignOut } from '@/lib/api/auth';
import { useUnreadCount } from '@/lib/api/inbox';
import { useLinkParulEmail, usePortalAccess } from '@/lib/api/portal';
import { useMyProfile } from '@/lib/api/profile';
import { errorMessage, strings } from '@/lib/strings';

/** T17: unverified (temporary-ID) students link their Parul mailbox here. */
function LinkParulEmail() {
  const link = useLinkParulEmail();
  const [email, setEmail] = useState('');
  const t = strings.link;

  return (
    <Card>
      <ThemedText type="heading">{t.title}</ThemedText>
      <ThemedText type="small">{t.body}</ThemedText>
      <TextField
        label={t.email}
        placeholder="2503031461401@paruluniversity.ac.in"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        inputMode="email"
      />
      {link.isSuccess ? <Notice tone="success">{t.sent}</Notice> : null}
      {link.error ? <Notice tone="danger">{errorMessage(link.error)}</Notice> : null}
      <Button label={t.submit} disabled={!email.trim()} loading={link.isPending} onPress={() => link.mutate(email)} />
    </Card>
  );
}

export default function ProfileScreen() {
  const profile = useMyProfile();
  const signOut = useSignOut();
  const access = usePortalAccess();
  const unread = useUnreadCount();
  const data = profile.data;
  const verified = data?.verification_status === 'verified';

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {profile.isPending ? <SkeletonList rows={1} cover /> : null}
          {data ? (
            <View style={styles.person}>
              {/* Everyone gets their own cloth too. */}
              <WeavePattern seed={data.id} cols={16} rows={16} style={styles.avatar} />
              <View style={styles.flex}>
                <ThemedText type="subtitle" accessibilityRole="header">
                  {data.full_name ?? strings.tabs.profile}
                </ThemedText>
                <ThemedText themeColor="textSecondary">{data.student_id ?? data.staff_mis_id}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {data.parul_email ?? data.personal_email}
                </ThemedText>
                <View style={styles.tag}>
                  <Tag
                    label={verified ? strings.profile.verified : strings.profile.unverified}
                    tone={verified ? 'success' : 'warning'}
                  />
                </View>
              </View>
            </View>
          ) : null}
          {profile.error ? <Notice tone="danger">{errorMessage(profile.error)}</Notice> : null}

          <View>
            {access.isStaff ? (
              <ListRow icon="gear" label={strings.portal.open} detail={strings.portal.detail} href="/manage" />
            ) : null}
            <ListRow icon="bell" label={strings.inbox.title} count={unread} href="/inbox" />
            <ListRow icon="award" label={strings.certificate.myCertificates} href="/certificates" />
            <ListRow icon="users" label={strings.clubs.open} detail={strings.clubs.detail} href="/clubs" />
          </View>

          {data?.verification_status === 'unverified' ? <LinkParulEmail /> : null}
          {Platform.OS === 'web' ? (
            <Card>
              <ThemedText type="heading">{strings.install.title}</ThemedText>
              <ThemedText type="small">{strings.install.iphone}</ThemedText>
              <ThemedText type="small">{strings.install.android}</ThemedText>
            </Card>
          ) : null}
          <Button
            label={strings.profile.signOut}
            icon="exit"
            variant="plain"
            loading={signOut.isPending}
            onPress={() => signOut.mutate()}
          />
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: ReadingWidth,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.four,
  },
  person: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  avatar: { width: 96, height: 96, borderRadius: Radius.surface },
  tag: { marginTop: Spacing.two },
});
