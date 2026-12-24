import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { ListRow } from '@/components/list-row';
import { BackButton, Notice, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VerifiedBadge } from '@/components/verified-badge';
import { WeavePattern } from '@/components/weave-pattern';
import { Radius, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useCompleteEvent } from '@/lib/api/certificates';
import {
  useCancelEvent,
  useCancelRegistration,
  useDownloadRoster,
  useEvent,
  useMyRegistration,
  useRegister,
} from '@/lib/api/events';
import { useIsEventOrganizer } from '@/lib/api/tickets';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { shareEvent } from '@/lib/share-event';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.events;

function OrganizerPanel({ eventId, startsAt, status }: { eventId: string; startsAt: string; status: string }) {
  const complete = useCompleteEvent(eventId);
  const cancelEvent = useCancelEvent(eventId);
  const csv = useDownloadRoster(eventId);
  const [confirming, setConfirming] = useState<'complete' | 'cancel' | null>(null);
  const completed = status === 'completed';
  const editable = !completed && status !== 'cancelled';
  // Read once on mount (render must stay pure); the DB re-checks the start time anyway.
  const [started] = useState(() => new Date(startsAt).getTime() <= Date.now());
  const error = csv.error ?? complete.error ?? cancelEvent.error;
  const to = (screen: 'scan' | 'display' | 'edit') => `/event/${eventId}/${screen}` as Href;

  return (
    <View style={styles.panel}>
      <SectionTitle>{strings.organizer.title}</SectionTitle>
      <Button label={strings.scan.open} icon="scan" onPress={() => router.push(to('scan'))} />
      <ListRow icon="screen" label={strings.display.open} detail={strings.display.detail} href={to('display')} />
      {editable ? <ListRow icon="edit" label={strings.organizer.edit} href={to('edit')} /> : null}
      <Button
        label={strings.organizer.csv}
        icon="download"
        variant="secondary"
        loading={csv.isPending}
        onPress={() => csv.mutate()}
      />
      {/* Re-running complete issues certificates for late (post-complete) check-ins. */}
      {started && confirming !== 'complete' ? (
        <Button label={strings.complete.button} icon="award" variant="secondary" onPress={() => setConfirming('complete')} />
      ) : null}
      {confirming === 'complete' ? (
        <>
          <Notice>{strings.complete.confirm}</Notice>
          <Button
            label={strings.complete.confirmButton}
            loading={complete.isPending}
            onPress={() => complete.mutate(undefined, { onSettled: () => setConfirming(null) })}
          />
          <Button label={strings.common.notNow} variant="plain" onPress={() => setConfirming(null)} />
        </>
      ) : null}
      {editable && confirming !== 'cancel' ? (
        <Button label={strings.organizer.cancel} variant="plain" onPress={() => setConfirming('cancel')} />
      ) : null}
      {confirming === 'cancel' ? (
        <>
          <Notice tone="warning">{strings.organizer.cancelConfirm}</Notice>
          <Button
            label={strings.organizer.cancelYes}
            variant="danger"
            loading={cancelEvent.isPending}
            onPress={() => cancelEvent.mutate(undefined, { onSettled: () => setConfirming(null) })}
          />
          <Button label={strings.common.notNow} variant="plain" onPress={() => setConfirming(null)} />
        </>
      ) : null}
      {complete.data ? (
        <Notice tone="success">{strings.complete.done(complete.data.issued, complete.data.total)}</Notice>
      ) : null}
      {error ? <Notice tone="danger">{errorMessage(error)}</Notice> : null}
    </View>
  );
}

function Fact({ icon, title, detail }: { icon: IconName; title: string; detail?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.fact}>
      <View style={[styles.factIcon, { backgroundColor: theme.backgroundElement }]}>
        <Icon name={icon} size={20} />
      </View>
      <View style={styles.flex}>
        <ThemedText style={styles.factTitle}>{title}</ThemedText>
        {detail ? (
          <ThemedText type="small" themeColor="textSecondary">
            {detail}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const event = useEvent(id);
  const registration = useMyRegistration(id);
  const register = useRegister();
  const cancel = useCancelRegistration();
  const isOrganizer = useIsEventOrganizer(id).data === true;
  const [shareNote, setShareNote] = useState<string | null>(null);

  const data = event.data;
  const isRegistered = registration.data?.status === 'registered';
  const closed = data?.status === 'completed' || data?.status === 'cancelled';
  const mutationError = register.error ?? cancel.error;

  return (
    <ThemedView style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <WeavePattern seed={id} cols={64} rows={24} style={[styles.cover, { height: 216 + insets.top }]} />
        <View style={[styles.topBar, { top: insets.top + Spacing.two }]}>
          <View style={styles.topBarInner}>
            <BackButton />
          </View>
        </View>

        <View style={styles.content}>
          {event.isPending ? <SkeletonList rows={2} /> : null}
          {!event.isPending && !data ? <Notice>{event.error ? errorMessage(event.error) : t.notFound}</Notice> : null}

          {data?.starts_at && data.ends_at ? (
            <>
              <ThemedText type="subtitle" accessibilityRole="header">
                {data.title}
              </ThemedText>
              {data.is_verified ? <VerifiedBadge /> : null}
              {data.status === 'cancelled' ? <Notice tone="danger">{strings.organizer.cancelled}</Notice> : null}
              {data.status === 'completed' ? <Notice>{strings.complete.completed}</Notice> : null}

              <View style={styles.facts}>
                <Fact
                  icon="calendar"
                  title={formatEventDate(data.starts_at)}
                  detail={t.istTime(formatEventTimeRange(data.starts_at, data.ends_at))}
                />
                <Fact icon="pin" title={data.venue ?? ''} />
                {data.organizer_name ? <Fact icon="user" title={data.organizer_name} detail={t.organizer} /> : null}
                <Fact icon="users" title={t.going(data.registered_count ?? 0)} />
              </View>

              {data.description ? <ThemedText>{data.description}</ThemedText> : null}

              <Button
                label={t.share}
                icon="share"
                variant="secondary"
                onPress={() =>
                  shareEvent(data.id!, data.title ?? '')
                    .then((how) => setShareNote(how === 'copied' ? t.linkCopied : null))
                    .catch(() => setShareNote(null))
                }
              />
              {shareNote ? <Notice tone="success">{shareNote}</Notice> : null}
              {isRegistered && !closed ? (
                <Button
                  label={t.cancel}
                  variant="plain"
                  loading={cancel.isPending}
                  onPress={() => cancel.mutate(data.id!)}
                />
              ) : null}
              {isOrganizer ? (
                <OrganizerPanel eventId={data.id!} startsAt={data.starts_at} status={data.status ?? ''} />
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>

      {data && (isRegistered || !closed) ? (
        <View
          style={[
            styles.footer,
            { borderColor: theme.border, backgroundColor: theme.background, paddingBottom: Spacing.three + insets.bottom },
          ]}>
          <View style={styles.footerInner}>
            {mutationError ? <Notice tone="danger">{errorMessage(mutationError)}</Notice> : null}
            {isRegistered ? (
              <View style={styles.registered}>
                <ThemedText style={[styles.flex, styles.factTitle]} themeColor="success" accessibilityRole="alert">
                  {t.registered}
                </ThemedText>
                <Button label={t.viewTicket} icon="ticket" onPress={() => router.push('/tickets')} />
              </View>
            ) : (
              <Button
                label={register.isPending ? t.registering : t.register}
                loading={register.isPending}
                disabled={registration.isPending}
                onPress={() => register.mutate(data.id!)}
              />
            )}
          </View>
        </View>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: Spacing.five },
  cover: { width: '100%' },
  topBar: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  topBarInner: { width: '100%', maxWidth: ReadingWidth + 32, paddingHorizontal: Spacing.three },
  content: {
    width: '100%',
    maxWidth: ReadingWidth + 32,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingTop: Spacing.four,
    gap: Spacing.three,
  },
  facts: { gap: Spacing.three, marginVertical: Spacing.two },
  fact: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  factIcon: { width: 44, height: 44, borderRadius: Radius.control, alignItems: 'center', justifyContent: 'center' },
  factTitle: { fontWeight: 600 },
  panel: { gap: Spacing.two },
  footer: { borderTopWidth: 1, paddingTop: Spacing.three, paddingHorizontal: Spacing.three, alignItems: 'center' },
  footerInner: { width: '100%', maxWidth: ReadingWidth, gap: Spacing.two },
  registered: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
