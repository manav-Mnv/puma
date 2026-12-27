import { Link, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { Notice, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { StagePage, StageTitle } from '@/components/stage-page';
import { ThemedText } from '@/components/themed-text';
import { VerifiedBadge } from '@/components/verified-badge';
import { ReadingWidth, Spacing } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';
import { useCompleteEvent } from '@/lib/api/certificates';
import {
  useCancelEvent,
  useCancelRegistration,
  useDownloadRoster,
  useEvent,
  useMyRegistration,
  useRegister,
  useWaitingPosition,
} from '@/lib/api/events';
import { useIsEventOrganizer } from '@/lib/api/tickets';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { shareEvent } from '@/lib/share-event';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.events;

function OrganizerPanel({
  eventId,
  startsAt,
  status,
  seatLimit,
  registeredCount,
  waitingCount,
}: {
  eventId: string;
  startsAt: string;
  status: string;
  seatLimit: number | null;
  registeredCount: number;
  waitingCount: number;
}) {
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
      {seatLimit !== null ? (
        <ThemedText type="smallBold">{strings.organizer.seatSummary(registeredCount, seatLimit, waitingCount)}</ThemedText>
      ) : null}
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

/** `clubId` makes the value a link to that club's page. */
function Fact({ label, value, clubId }: { label: string; value: string; clubId?: string | null }) {
  return (
    <View style={styles.fact}>
      <ThemedText style={styles.factLabel}>{label}</ThemedText>
      {clubId ? (
        <Link href={{ pathname: '/club/[id]', params: { id: clubId } }} style={styles.factLink}>
          <ThemedText style={[styles.factValue, styles.underlined]}>{value}</ThemedText>
        </Link>
      ) : (
        <ThemedText style={styles.factValue}>{value}</ThemedText>
      )}
    </View>
  );
}

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const wide = useWide();
  const event = useEvent(id);
  const registration = useMyRegistration(id);
  const register = useRegister();
  const cancel = useCancelRegistration();
  const isOrganizer = useIsEventOrganizer(id).data === true;
  const [shareNote, setShareNote] = useState<string | null>(null);

  const data = event.data;
  const title = data?.title ?? '';
  const isRegistered = registration.data?.status === 'registered';
  const isWaiting = registration.data?.status === 'waiting';
  const waitingPosition = useWaitingPosition(id, isWaiting);
  const registeredCount = data?.registered_count ?? 0;
  const waitingCount = data?.waiting_count ?? 0;
  const seatLimit = data?.seat_limit ?? null;
  const seatsLeft = seatLimit !== null ? Math.max(0, seatLimit - registeredCount) : null;
  const isFull = seatLimit !== null && seatsLeft === 0;
  const closed = data?.status === 'completed' || data?.status === 'cancelled';
  const mutationError = register.error ?? cancel.error;

  const action =
    data && (isRegistered || isWaiting || !closed) ? (
      <View style={styles.actionInner}>
        {mutationError ? <Notice tone="danger">{errorMessage(mutationError)}</Notice> : null}
        <View style={styles.action}>
          <View style={styles.flex}>
            {isRegistered ? (
              <ThemedText style={styles.factValue} accessibilityRole="alert">
                {t.registered}
              </ThemedText>
            ) : isWaiting ? (
              <ThemedText style={styles.factValue} accessibilityRole="alert">
                {waitingPosition.data ? t.onWaitlist(waitingPosition.data) : t.onWaitlistUnknown}
              </ThemedText>
            ) : seatsLeft !== null ? (
              <ThemedText style={styles.factValue}>
                {isFull ? t.full : t.seatsLeft(seatsLeft)}
              </ThemedText>
            ) : null}
            <ThemedText type="small">
              {isWaiting ? t.waitlistHint : isRegistered && closed ? t.hasBadge : t.winBadge}
            </ThemedText>
          </View>
          {isRegistered ? (
            <Button label={t.viewTicket} icon="ticket" onPress={() => router.push('/tickets')} />
          ) : isWaiting ? (
            <Button
              label={t.leaveWaitlist}
              variant="secondary"
              loading={cancel.isPending}
              onPress={() => cancel.mutate(data.id!)}
            />
          ) : (
            <Button
              label={register.isPending ? t.registering : isFull ? t.joinWaitlist : t.register}
              loading={register.isPending}
              disabled={registration.isPending}
              onPress={() => register.mutate(data.id!)}
            />
          )}
        </View>
      </View>
    ) : null;

  return (
    <StagePage title={title} action={action}>
      {event.isPending ? <SkeletonList rows={2} /> : null}
      {!event.isPending && !data ? <Notice>{event.error ? errorMessage(event.error) : t.notFound}</Notice> : null}

      {data?.starts_at && data.ends_at ? (
        <>
          <StageTitle>{title}</StageTitle>
          {data.is_verified ? <VerifiedBadge /> : null}
          {data.status === 'cancelled' ? <Notice tone="danger">{strings.organizer.cancelled}</Notice> : null}
          {data.status === 'completed' ? <Notice>{strings.complete.completed}</Notice> : null}

          <View style={styles.facts}>
            <Fact
              label={t.whenLabel}
              value={`${formatEventDate(data.starts_at)}, ${t.istTime(formatEventTimeRange(data.starts_at, data.ends_at))}`}
            />
            <Fact label={t.whereLabel} value={data.venue ?? ''} />
            {data.organizer_name ? <Fact label={t.hostLabel} value={data.organizer_name} clubId={data.club_id} /> : null}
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
            <OrganizerPanel
              eventId={data.id!}
              startsAt={data.starts_at}
              status={data.status ?? ''}
              seatLimit={seatLimit}
              registeredCount={registeredCount}
              waitingCount={waitingCount}
            />
          ) : null}
        </>
      ) : null}
    </StagePage>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  facts: { gap: 6, marginVertical: Spacing.one },
  fact: { flexDirection: 'row' },
  factLabel: { width: 70, fontWeight: 500 },
  factValue: { flex: 1, fontWeight: 700 },
  factLink: { flex: 1 },
  underlined: { textDecorationLine: 'underline' },
  panel: { gap: Spacing.two },
  actionInner: { width: '100%', maxWidth: ReadingWidth, gap: Spacing.two },
  action: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
