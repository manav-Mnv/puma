import { router, type Href } from 'expo-router';
import { use, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { LegalLinks } from '@/components/legal';
import { ListRow } from '@/components/list-row';
import { Pile } from '@/components/pile';
import { Card, Notice } from '@/components/screen';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Radius, ReadingWidth, Spacing, Themes } from '@/constants/theme';
import { setDarkMode, useDarkMode } from '@/hooks/use-dark-mode';
import { OfficeLook, ThemeScope, useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useDeleteMyAccount, useSignOut } from '@/lib/api/auth';
import { useMyBadges } from '@/lib/api/badges';
import { useUnreadCount } from '@/lib/api/inbox';
import { useLinkParulEmail, usePortalAccess } from '@/lib/api/portal';
import { useMyProfile } from '@/lib/api/profile';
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

/** Drawn like the rows above it. The whole row is the switch. */
function DarkModeRow() {
  const dark = useDarkMode();
  const theme = useTheme();
  const toggle = () => setDarkMode(!dark);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: dark }}
      aria-checked={dark}
      accessibilityLabel={strings.profile.darkMode}
      onPress={toggle}
      // Browsers press a switch with Space too; React Native Web only does Enter by itself.
      {...(Platform.OS === 'web' && {
        onKeyDown: (e: { key: string; preventDefault: () => void }) => {
          if (e.key !== ' ') return;
          e.preventDefault();
          toggle();
        },
      })}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.backgroundElement }]}>
      <View style={[styles.rowIcon, { backgroundColor: theme.backgroundElement }]}>
        <Icon name="moon" size={20} />
      </View>
      <ThemedText style={styles.rowLabel}>{strings.profile.darkMode}</ThemedText>
      <View style={[styles.track, { borderColor: theme.text, backgroundColor: dark ? theme.primary : 'transparent' }]}>
        <View style={[styles.knob, dark ? [styles.knobOn, { backgroundColor: theme.onPrimary }] : { backgroundColor: theme.text }]} />
      </View>
    </Pressable>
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
  const unverified = useMyProfile().data?.verification_status === 'unverified';
  const signOut = useSignOut();
  const access = usePortalAccess();
  const unread = useUnreadCount();
  const dark = useDarkMode();
  const theme = useTheme();
  // Beside the staff menu `card` is grey, which would swallow the circles and cards on the sheet.
  const beside = use(OfficeLook);
  const sheet = beside && !dark ? Themes.paper.background : theme.card;

  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView
          contentContainerStyle={wide ? styles.scrollWide : styles.scroll}
          keyboardShouldPersistTaps="handled">
          <MyPile wide={wide} />
          {/* A white sheet when light, the dark card colour when dark. */}
          <ThemeScope value={dark ? null : Themes.paper}>
            <View testID="profile-sheet" style={[styles.sheet, { backgroundColor: sheet }, wide && styles.sheetWide]}>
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
                  <DarkModeRow />
                </View>
                {unverified ? <LinkParulEmail /> : null}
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
  page: { flex: 1 },
  scroll: { flexGrow: 1 },
  scrollWide: { flexGrow: 1, flexDirection: 'row', width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.four },
  pile: { height: 460 },
  pileWide: { flex: 1.5, minHeight: 620 },
  // Touches go through the words to the badges behind them.
  words: { padding: 20, paddingTop: Spacing.four, gap: Spacing.one, alignItems: 'flex-start', pointerEvents: 'none' },
  sheet: {
    flexGrow: 1,
    borderTopLeftRadius: Radius.surface,
    borderTopRightRadius: Radius.surface,
    padding: 20,
    paddingBottom: BottomTabInset + Spacing.four,
    alignItems: 'center',
  },
  sheetWide: { flex: 1, paddingBottom: Spacing.four, paddingTop: Spacing.four },
  sheetInner: { width: '100%', maxWidth: ReadingWidth, gap: Spacing.three },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Radius.control,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
    marginHorizontal: -Spacing.two,
  },
  rowIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontWeight: 700 },
  track: { width: 52, height: 30, borderRadius: Radius.pill, borderWidth: 2, padding: 3 },
  knob: { width: 20, height: 20, borderRadius: 10 },
  knobOn: { alignSelf: 'flex-end' },
});
