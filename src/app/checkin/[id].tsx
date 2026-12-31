import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { OpenInApp } from '@/components/open-in-app';
import { EdgeLoader, Pile } from '@/components/pile';
import { BackButton, Notice, Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useMyBadges } from '@/lib/api/badges';
import { useSelfCheckIn } from '@/lib/api/tickets';
import { badgeFor } from '@/lib/design/badge';
import { buzz } from '@/lib/haptics';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.selfCheckIn;

/** The moment that matters: the new badge drops onto the ones you already have. */
function Done({ title, message }: { title: string; message: string }) {
  const insets = useSafeAreaInsets();
  const badges = useMyBadges();
  const theme = useTheme();
  const [landed, setLanded] = useState(false);
  const old = badges.titles.filter((x) => x !== title).slice(-20);

  useEffect(() => {
    if (badges.isPending) return;
    const timer = setTimeout(() => setLanded(true), 150);
    return () => clearTimeout(timer);
  }, [badges.isPending]);

  return (
    <View style={[styles.done, { backgroundColor: theme.background }]}>
      {badges.isPending ? null : (
        <Pile
          settled
          style={StyleSheet.absoluteFill}
          items={[
            ...old.map((x) => ({ badge: badgeFor(x), size: 78 })),
            ...(landed ? [{ badge: badgeFor(title), size: 150 }] : []),
          ]}
        />
      )}
      <View style={[styles.words, { paddingTop: insets.top + Spacing.four }]}>
        <BackButton backTo="/tickets" />
        <ThemedText type="title" accessibilityRole="header" style={styles.giant}>
          {t.doneTitle}
        </ThemedText>
        <ThemedText type="heading" accessibilityRole="alert">
          {message}
        </ThemedText>
        <ThemedText>
          {t.newBadge} {t.next}
        </ThemedText>
        <View style={styles.action}>
          <Button label={t.seePile} onPress={() => router.replace('/profile')} />
        </View>
      </View>
    </View>
  );
}

/** Opened by scanning the Mode B screen QR: checks the student in straight away. */
export default function SelfCheckIn() {
  const { id, c } = useLocalSearchParams<{ id: string; c?: string }>();
  const checkIn = useSelfCheckIn();
  const { mutate, data: result, error } = checkIn;

  useEffect(() => {
    if (id && c) mutate({ eventId: id, code: c });
  }, [id, c, mutate]);

  useEffect(() => {
    if (result) buzz('success');
    else if (error) buzz('error');
  }, [result, error]);

  if (result) {
    const title = result.event_title;
    return <Done title={title} message={result.status === 'ok' ? t.ok(title) : t.already(title)} />;
  }

  // The event page is where someone who hasn't registered yet can fix that.
  const canRegister = error instanceof Error && error.message === 'not_registered';
  const needsRescan =
    error instanceof Error &&
    (error.message === 'checkin_code_expired' || error.message === 'invalid_checkin_code');

  return (
    <Screen title={t.title} backTo="/tickets">
      {checkIn.isPending ? (
        <View style={styles.center}>
          <EdgeLoader width={220} />
          <ThemedText>{t.working}</ThemedText>
        </View>
      ) : null}
      {error ? <Notice tone="danger">{errorMessage(error)}</Notice> : null}
      {!c ? <Notice tone="danger">{strings.errors.invalid_checkin_code}</Notice> : null}
      {needsRescan ? <Button label={strings.studentScan.again} onPress={() => router.replace('/checkin')} /> : null}
      {canRegister ? (
        <Button
          label={t.openEvent}
          onPress={() => router.replace({ pathname: '/event/[id]', params: { id } })}
        />
      ) : null}
      <Button label={t.toTickets} variant="secondary" onPress={() => router.replace('/tickets')} />
      {c ? <OpenInApp path={`/checkin/${id}?c=${encodeURIComponent(c)}`} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five },
  done: { flex: 1 },
  words: { width: '100%', maxWidth: ReadingWidth + 40, alignSelf: 'center', padding: 20, gap: Spacing.two, pointerEvents: 'box-none' },
  giant: { fontSize: 72, lineHeight: 68, letterSpacing: -3.6, marginTop: Spacing.two },
  action: { alignSelf: 'flex-start', marginTop: Spacing.two },
});
