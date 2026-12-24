import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { LoomLoader } from '@/components/edge-mark';
import { OpenInApp } from '@/components/open-in-app';
import { Notice, Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { WeavePattern } from '@/components/weave-pattern';
import { Radius, Spacing } from '@/constants/theme';
import { useSelfCheckIn } from '@/lib/api/tickets';
import { buzz } from '@/lib/haptics';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.selfCheckIn;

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

  // The event page is where someone who hasn't registered yet can fix that.
  const canRegister = error instanceof Error && error.message === 'not_registered';

  return (
    <Screen title={result ? t.doneTitle : t.title} backTo="/tickets">
      {checkIn.isPending ? (
        <View style={styles.center}>
          <LoomLoader />
          <ThemedText themeColor="textSecondary">{t.working}</ThemedText>
        </View>
      ) : null}
      {result ? (
        <>
          <WeavePattern seed={id} cols={48} rows={24} style={styles.cloth} />
          <ThemedText type="heading" themeColor="success" accessibilityRole="alert">
            {result.status === 'ok' ? t.ok(result.event_title) : t.already(result.event_title)}
          </ThemedText>
          <ThemedText themeColor="textSecondary">{t.next}</ThemedText>
        </>
      ) : null}
      {error ? <Notice tone="danger">{errorMessage(error)}</Notice> : null}
      {!c ? <Notice tone="danger">{strings.errors.invalid_checkin_code}</Notice> : null}
      {canRegister ? (
        <Button
          label={t.openEvent}
          onPress={() => router.replace({ pathname: '/event/[id]', params: { id } })}
        />
      ) : null}
      <Button label={t.toTickets} variant="secondary" onPress={() => router.replace('/tickets')} />
      {!result && c ? <OpenInApp path={`/checkin/${id}?c=${encodeURIComponent(c)}`} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five },
  cloth: { width: '100%', aspectRatio: 2, borderRadius: Radius.surface },
});
