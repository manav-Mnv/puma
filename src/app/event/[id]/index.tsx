import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { Motion } from '@/components/motion';
import { BackButton, Notice, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VerifiedBadge } from '@/components/verified-badge';
import { MaxContentWidth, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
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
import { badgeFor, panelFor } from '@/lib/design/badge';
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

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <ThemedText style={styles.factLabel}>{label}</ThemedText>
      <ThemedText style={styles.factValue}>{value}</ThemedText>
    </View>
  );
}

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const wide = useWide();
  const insets = useSafeAreaInsets();
  const event = useEvent(id);
  const registration = useMyRegistration(id);
  const register = useRegister();
  const cancel = useCancelRegistration();
  const isOrganizer = useIsEventOrganizer(id).data === true;
  const [shareNote, setShareNote] = useState<string | null>(null);

  const data = event.data;
  const title = data?.title ?? '';
  const isRegistered = registration.data?.status === 'registered';
  const closed = data?.status === 'completed' || data?.status === 'cancelled';
  const mutationError = register.error ?? cancel.error;

  const stage = (
    <View
      style={[
        wide ? styles.stageWide : [styles.stage, { height: 246 + insets.top }],
        { backgroundColor: data ? panelFor(title) : theme.backgroundElement },
      ]}>
      {data ? (
        <Motion kind="roll" style={wide ? null : styles.badge}>
          <Badge badge={badgeFor(title)} size={wide ? 380 : 256} />
        </Motion>
      ) : null}
    </View>
  );
  const action =
    data && (isRegistered || !closed) ? (
      <View style={styles.actionInner}>
        {mutationError ? <Notice tone="danger">{errorMessage(mutationError)}</Notice> : null}
        <View style={styles.action}>
          <View style={styles.flex}>
            {isRegistered ? (
              <ThemedText style={styles.factValue} accessibilityRole="alert">
                {t.registered}
              </ThemedText>
            ) : null}
            <ThemedText type="small">{isRegistered && closed ? t.hasBadge : t.winBadge}</ThemedText>
          </View>
          {isRegistered ? (
            <Button label={t.viewTicket} icon="ticket" onPress={() => router.push('/tickets')} />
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
    ) : null;

  return (
    <ThemedView style={styles.flex}>
      <ScrollView contentContainerStyle={wide ? [styles.split, { paddingTop: insets.top + Spacing.four }] : styles.scroll}>
        {wide ? null : stage}
        {wide ? null : (
          <View style={[styles.back, { top: insets.top + Spacing.three }]}>
            <BackButton />
          </View>
        )}

        <View style={[styles.content, wide && styles.contentWide]}>
          {wide ? <BackButton /> : null}
          {event.isPending ? <SkeletonList rows={2} /> : null}
          {!event.isPending && !data ? <Notice>{event.error ? errorMessage(event.error) : t.notFound}</Notice> : null}

          {data?.starts_at && data.ends_at ? (
            <>
              <ThemedText type="title" accessibilityRole="header" style={wide ? styles.titleWide : null}>
                {title}
              </ThemedText>
              {data.is_verified ? <VerifiedBadge /> : null}
              {data.status === 'cancelled' ? <Notice tone="danger">{strings.organizer.cancelled}</Notice> : null}
              {data.status === 'completed' ? <Notice>{strings.complete.completed}</Notice> : null}

              <View style={styles.facts}>
                <Fact
                  label={t.whenLabel}
                  value={`${formatEventDate(data.starts_at)}, ${t.istTime(formatEventTimeRange(data.starts_at, data.ends_at))}`}
                />
                <Fact label={t.whereLabel} value={data.venue ?? ''} />
                {data.organizer_name ? <Fact label={t.hostLabel} value={data.organizer_name} /> : null}
              </View>

              {data.description ? <ThemedText>{data.description}</ThemedText> : null}
              <ThemedText type="heading">{t.going(data.registered_count ?? 0)}</ThemedText>
              {wide ? action : null}

              <Button
                label={t.share}
                icon="share"
                variant="secondary"
                onPress={() =>
                  shareEvent(data.id!, title)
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
        {wide ? stage : null}
      </ScrollView>

      {!wide && action ? (
        <View style={[styles.footer, { backgroundColor: theme.background, paddingBottom: Spacing.three + insets.bottom }]}>
          {action}
        </View>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: Spacing.four },
  split: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 48,
    paddingHorizontal: 20,
    paddingBottom: Spacing.five,
  },
  stage: { width: '100%', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  stageWide: { flex: 1, height: 560, borderRadius: 44, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badge: { marginBottom: -34, marginLeft: 72 },
  back: { position: 'absolute', left: 20 },
  content: { width: '100%', maxWidth: ReadingWidth + 40, alignSelf: 'center', padding: 20, gap: Spacing.three },
  contentWide: { flex: 1, alignSelf: 'flex-start', padding: 0, maxWidth: undefined },
  titleWide: { fontSize: 72, lineHeight: 68, letterSpacing: -3.6 },
  facts: { gap: 6, marginVertical: Spacing.one },
  fact: { flexDirection: 'row' },
  factLabel: { width: 70, fontWeight: 500 },
  factValue: { flex: 1, fontWeight: 700 },
  panel: { gap: Spacing.two },
  footer: { paddingTop: Spacing.three, paddingHorizontal: 20, alignItems: 'center' },
  actionInner: { width: '100%', maxWidth: ReadingWidth, gap: Spacing.two },
  action: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
