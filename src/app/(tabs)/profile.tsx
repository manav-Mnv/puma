import { use, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DarkModeRow, DeleteAccountSection, LinkParulEmail } from '@/components/account';
import { Button } from '@/components/button';
import { LegalLinks } from '@/components/legal';
import { ListRow } from '@/components/list-row';
import { OfficeProfile } from '@/components/office/profile';
import { Pile } from '@/components/pile';
import { ChipGroup } from '@/components/chip-group';
import { Card, Notice } from '@/components/screen';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Radius, ReadingWidth, Spacing, Themes } from '@/constants/theme';
import { useDarkMode } from '@/hooks/use-dark-mode';
import { OfficeLook, ThemeScope, useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useSignOut } from '@/lib/api/auth';
import { useMyBadges, useMyPoints } from '@/lib/api/badges';
import { useUnreadCount } from '@/lib/api/inbox';
import { usePortalAccess } from '@/lib/api/portal';
import { useMyProfile } from '@/lib/api/profile';
import { formatMonth } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

/** Most badges that fall at once. Older ones are still under Certificates. */
const PILE_MAX = 28;
const ALL = 'all';

function MyPile({ wide }: { wide: boolean }) {
  const profile = useMyProfile();
  const badges = useMyBadges();
  const [picked, setPicked] = useState<number | null>(null);
  const data = profile.data;
  const verified = data?.verification_status === 'verified';
  const points = useMyPoints();
  // One month at a time falls in. Everything together only when asked for.
  const [chosen, setChosen] = useState<string | null>(null);
  const month = chosen ?? badges.months[0]?.key ?? ALL;
  const titles = month === ALL ? badges.titles : (badges.months.find((m) => m.key === month)?.titles ?? []);
  const pile = titles.slice(-PILE_MAX);
  const size = wide ? 104 : pile.length > 16 ? 62 : pile.length > 7 ? 72 : 88;

  return (
    <View style={wide ? styles.pileWide : styles.pile}>
      {/* Your own face lies in the pile too, so a new account is never empty. */}
      {data && !badges.isPending ? (
        <Pile
          // A new month falls in afresh.
          key={month}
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
          {badges.error ? strings.tabs.profile : strings.profile.count(titles.length)}
        </ThemedText>
        {badges.error ? <Notice tone="danger">{strings.profile.badgesFailed}</Notice> : null}
        {/* Only students earn points: someone with no student ID has none to show. */}
        {data?.student_id && !data.is_staff ? (
          points.data !== undefined ? (
            <ThemedText type="heading">{strings.profile.points(points.data)}</ThemedText>
          ) : points.error ? (
            <ThemedText type="small">{strings.profile.pointsFailed}</ThemedText>
          ) : null
        ) : null}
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
        {badges.isPending || badges.error ? null : (
          <ThemedText type="smallBold" accessibilityLiveRegion="polite">
            {(picked !== null && pile[picked]) ||
              (pile.length
                ? strings.profile.pick
                : badges.titles.length
                  ? strings.profile.noneThisMonth
                  : strings.profile.first)}
          </ThemedText>
        )}
      </View>
      {/* One row that slides, so the chips never climb over the badges. */}
      {badges.titles.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.months}
          contentContainerStyle={styles.monthsRow}>
          <ChipGroup
            label={strings.profile.months}
            hideLabel
            options={[
              ...badges.months.map((m) => ({ value: m.key, label: formatMonth(m.key) })),
              { value: ALL, label: strings.profile.allBadges },
            ]}
            value={month}
            onChange={(next) => {
              setPicked(null);
              setChosen(next);
            }}
          />
        </ScrollView>
      ) : null}
    </View>
  );
}

export default function ProfileRoute() {
  return use(OfficeLook) ? <OfficeProfile /> : <ProfileScreen />;
}

function ProfileScreen() {
  const wide = useWide();
  const unverified = useMyProfile().data?.verification_status === 'unverified';
  const signOut = useSignOut();
  const access = usePortalAccess();
  const unread = useUnreadCount();
  const dark = useDarkMode();
  const theme = useTheme();

  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView
          contentContainerStyle={wide ? styles.scrollWide : styles.scroll}
          keyboardShouldPersistTaps="handled">
          <MyPile wide={wide} />
          {/* A white sheet when light, the dark card colour when dark. */}
          <ThemeScope value={dark ? null : Themes.paper}>
            <View testID="profile-sheet" style={[styles.sheet, { backgroundColor: theme.card }, wide && styles.sheetWide]}>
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
  // Only as wide as its chips, so touches beside it reach the badges.
  months: { flexGrow: 0, alignSelf: 'flex-start', maxWidth: '100%' },
  monthsRow: { paddingHorizontal: 20 },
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
});
