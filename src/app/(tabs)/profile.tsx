import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { LegalLinks } from '@/components/legal';
import { ListRow } from '@/components/list-row';
import { Pile } from '@/components/pile';
import { Card, Notice } from '@/components/screen';
import { StudentRecordSection } from '@/components/student-record-section';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Paint, Radius, ReadingWidth, Spacing, Themes } from '@/constants/theme';
import { ThemeScope } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useDeleteMyAccount, useSignOut } from '@/lib/api/auth';
import { useMyBadges } from '@/lib/api/badges';
import { useMyCertificates } from '@/lib/api/certificates';
import { useMyActivityEvents } from '@/lib/api/days';
import { useUnreadCount } from '@/lib/api/inbox';
import { useLinkParulEmail, usePortalAccess } from '@/lib/api/portal';
import { useMyProfile } from '@/lib/api/profile';
import { useMyRoles } from '@/lib/api/roles';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

/** Most badges that fall at once. Older ones are still under Certificates. */
const PILE_MAX = 28;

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

function MyPile({ wide }: { wide: boolean }) {
  const profile = useMyProfile();
  const badges = useMyBadges();
  const [picked, setPicked] = useState<number | null>(null);
  const data = profile.data;
  const verified = data?.verification_status === 'verified';
  const pile = badges.titles.slice(-PILE_MAX);
  const size = wide ? 104 : pile.length > 16 ? 62 : pile.length > 7 ? 72 : 88;

  return (
    <View style={wide ? styles.pileWide : styles.pile}>
      {/* Your own face lies in the pile too, so a new account is never empty. */}
      {data && !badges.isPending ? (
        <Pile
          inScroll
          style={StyleSheet.absoluteFill}
          items={[
            { badge: badgeFor(data.full_name ?? data.id, 'person'), size: size * 1.2 },
            ...pile.map((title) => ({ badge: badgeFor(title), size })),
          ]}
          onPick={(i) => setPicked(i - 1)}
        />
      ) : null}
      <View style={styles.words}>
        <ThemedText type="title" accessibilityRole="header">
          {strings.profile.count(badges.titles.length)}
        </ThemedText>
        {data ? (
          <>
            <ThemedText type="heading">{data.full_name ?? strings.tabs.profile}</ThemedText>
            <ThemedText type="small">{data.student_id ?? data.staff_mis_id}</ThemedText>
            <ThemedText type="small">{data.parul_email ?? data.personal_email}</ThemedText>
            <Tag
              label={verified ? strings.profile.verified : strings.profile.unverified}
              tone={verified ? 'success' : 'warning'}
            />
          </>
        ) : null}
        {profile.error ? <Notice tone="danger">{errorMessage(profile.error)}</Notice> : null}
        {badges.isPending ? null : (
          <ThemedText type="smallBold" accessibilityLiveRegion="polite">
            {(picked !== null && pile[picked]) || (pile.length ? strings.profile.pick : strings.profile.first)}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

function DeleteAccountSection() {
  const [confirming, setConfirming] = useState(false);
  const del = useDeleteMyAccount();

  if (!confirming) {
    return (
      <Button
        label={strings.profile.deleteAccount}
        variant="plain"
        onPress={() => {
          del.reset();
          setConfirming(true);
        }}
      />
    );
  }

  return (
    <Card>
      <ThemedText type="heading">{strings.profile.deleteTitle}</ThemedText>
      <Notice tone="danger">{strings.profile.deleteWarning}</Notice>
      <Button
        label={strings.profile.deleteGuide}
        variant="plain"
        onPress={() => router.push('/delete-account' as Href)}
      />
      {del.error ? <Notice tone="danger">{errorMessage(del.error)}</Notice> : null}
      <Button
        label={strings.profile.deleteConfirm}
        variant="danger"
        loading={del.isPending}
        onPress={() => del.mutate()}
      />
      <Button
        label={strings.profile.deleteCancel}
        variant="secondary"
        disabled={del.isPending}
        onPress={() => setConfirming(false)}
      />
    </Card>
  );
}

export default function ProfileScreen() {
  const wide = useWide();
  const profileQuery = useMyProfile();
  const profile = profileQuery.data;
  const activity = useMyActivityEvents();
  const roles = useMyRoles();
  const certificates = useMyCertificates();
  const unverified = profile?.verification_status === 'unverified';
  const signOut = useSignOut();
  const access = usePortalAccess();
  const unread = useUnreadCount();
  const recordLoading =
    profileQuery.isPending || activity.isPending || roles.isPending || certificates.isPending;
  // Failed with nothing to show: an empty record here would be false.
  const recordQueries = [profileQuery, activity, roles, certificates];
  const failed = recordQueries.filter((q) => q.error && q.data === undefined);

  return (
    <View style={styles.page}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView
          contentContainerStyle={wide ? styles.scrollWide : styles.scroll}
          keyboardShouldPersistTaps="handled">
          <MyPile wide={wide} />
          <ThemeScope value={Themes.paper}>
            <View style={[styles.sheet, wide && styles.sheetWide]}>
              <View style={styles.sheetInner}>
                <View>
                  {access.isAD ? (
                    <ListRow icon="shield" label={strings.ad.open} detail={strings.ad.detail} href="/ad" />
                  ) : null}
                  {access.isStaff ? (
                    <ListRow icon="gear" label={strings.portal.open} detail={strings.portal.detail} href="/manage" />
                  ) : null}
                  <ListRow icon="award" label={strings.certificate.myCertificates} href="/certificates" />
                  <ListRow icon="bell" label={strings.inbox.title} count={unread} href="/inbox" />
                </View>
                {unverified ? <LinkParulEmail /> : null}
                <StudentRecordSection
                  studentName={profile?.full_name}
                  studentId={profile?.student_id ?? profile?.staff_mis_id}
                  loading={recordLoading}
                  error={failed[0]?.error}
                  onRetry={() => failed.forEach((q) => void q.refetch())}
                  activityEvents={activity.data ?? []}
                  scopedRoles={roles.data ?? []}
                  certificates={certificates.data ?? []}
                />
                {Platform.OS === 'web' ? (
                  <Card>
                    <ThemedText type="heading">{strings.install.title}</ThemedText>
                    <ThemedText type="small">{strings.install.iphone}</ThemedText>
                    <ThemedText type="small">{strings.install.android}</ThemedText>
                  </Card>
                ) : null}
                <LegalLinks />
                <Button
                  label={strings.profile.signOut}
                  icon="exit"
                  variant="plain"
                  loading={signOut.isPending}
                  onPress={() => signOut.mutate()}
                />
                <DeleteAccountSection />
              </View>
            </View>
          </ThemeScope>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: Paint.yellow },
  scroll: { flexGrow: 1 },
  scrollWide: { flexGrow: 1, flexDirection: 'row', width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.four },
  pile: { height: 460 },
  pileWide: { flex: 1.5, minHeight: 620 },
  // Touches go through the words to the badges behind them.
  words: { padding: 20, paddingTop: Spacing.four, gap: Spacing.one, alignItems: 'flex-start', pointerEvents: 'none' },
  sheet: {
    flexGrow: 1,
    backgroundColor: Paint.white,
    borderTopLeftRadius: Radius.surface,
    borderTopRightRadius: Radius.surface,
    padding: 20,
    paddingBottom: BottomTabInset + Spacing.four,
    alignItems: 'center',
  },
  sheetWide: { flex: 1, paddingBottom: Spacing.four, paddingTop: Spacing.four },
  sheetInner: { width: '100%', maxWidth: ReadingWidth, gap: Spacing.three },
});
