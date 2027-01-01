import { Link, router, useLocalSearchParams, type Href } from 'expo-router';
import { use, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { EventDays } from '@/components/event-days';
import { EventPageContent } from '@/components/event-page-content';
import { LateQuestions } from '@/components/late-questions';
import { ListRow } from '@/components/list-row';
import { OfficeEventPage } from '@/components/office/event';
import { readAnswers, RegisterQuestions } from '@/components/register-questions';
import { Notice, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { StagePage, StageTitle } from '@/components/stage-page';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VerifiedBadge } from '@/components/verified-badge';
import { ReadingWidth, Spacing } from '@/constants/theme';
import { OfficeLook } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useCompleteEvent } from '@/lib/api/certificates';
import { useEventDays } from '@/lib/api/days';
import {
  useCancelEvent,
  useCancelRegistration,
  useDownloadRoster,
  useEvent,
  useIsCheckedIn,
  useMyRegistration,
  useRegister,
  useWaitingPosition,
} from '@/lib/api/events';
import {
  hasRegistrationDetails,
  useMyProfile,
  useSaveRegistrationDetails,
  type RegistrationDetailsInput,
} from '@/lib/api/profile';
import { useEventQuestions, type Answers } from '@/lib/api/questions';
import {
  useAddEventHelper,
  useCanCheckIn,
  useEventHelpers,
  useIsEventOrganizer,
  useRemoveEventHelper,
} from '@/lib/api/tickets';
import { formatDayRange, formatEventDate, formatEventTimeRange, lastsDays } from '@/lib/datetime';
import { shareEvent } from '@/lib/share-event';
import { errorMessage, strings } from '@/lib/strings';
import { isValidPhone } from '@/lib/validation/student-id';

const t = strings.events;
const o = strings.onboarding;
const YEARS = [1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }));
const SEMESTERS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
const RESIDENCES = [
  { value: 'hosteller', label: o.hosteller },
  { value: 'day_scholar', label: o.dayScholar },
] as const;

function RegistrationDetailsModal({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const saveDetails = useSaveRegistrationDetails();
  const [course, setCourse] = useState('');
  const [year, setYear] = useState<number | null>(null);
  const [semester, setSemester] = useState<number | null>(null);
  const [phone, setPhone] = useState('');
  const [residence, setResidence] = useState<RegistrationDetailsInput['residence'] | null>(null);

  const valid = !!course.trim() && !!year && !!semester && !!residence && isValidPhone(phone);

  async function submit() {
    if (!valid) return;
    await saveDetails.mutateAsync({
      course: course.trim(),
      year: year!,
      semester: semester!,
      phone,
      residence: residence!,
    });
    onSaved();
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex}>
          <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.modalInner}>
              <ThemedText type="title" accessibilityRole="header">
                {o.detailsTitle}
              </ThemedText>
              <ThemedText type="small">{o.detailsBody}</ThemedText>
              <TextField
                label={o.course}
                placeholder={o.coursePlaceholder}
                value={course}
                onChangeText={setCourse}
              />
              <ChipGroup label={o.year} options={YEARS} value={year} onChange={setYear} />
              <ChipGroup label={o.semester} options={SEMESTERS} value={semester} onChange={setSemester} />
              <ChipGroup label={o.residence} options={RESIDENCES} value={residence} onChange={setResidence} />
              <TextField
                label={o.phone}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                inputMode="tel"
                autoComplete="tel"
              />
              {saveDetails.error ? <Notice tone="danger">{errorMessage(saveDetails.error)}</Notice> : null}
              <Button
                label={o.detailsSave}
                disabled={!valid}
                loading={saveDetails.isPending}
                onPress={() => {
                  submit().catch(() => undefined);
                }}
              />
              <Button label={strings.common.notNow} variant="plain" onPress={onClose} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

function HelpersSection({ eventId }: { eventId: string }) {
  const helpers = useEventHelpers(eventId, true);
  const addHelper = useAddEventHelper(eventId);
  const removeHelper = useRemoveEventHelper(eventId);
  const [studentId, setStudentId] = useState('');
  const list = helpers.data ?? [];
  const full = list.length >= 10;
  const error = addHelper.error ?? removeHelper.error ?? helpers.error;

  return (
    <View style={styles.helpers}>
      <SectionTitle>{strings.helpers.title}</SectionTitle>
      <ThemedText type="small">{strings.helpers.hint}</ThemedText>
      <ThemedText type="smallBold">{strings.helpers.limit(list.length)}</ThemedText>
      {list.length ? (
        <View style={styles.helperList}>
          {list.map((h) => (
            <View key={h.user_id} style={styles.helperRow}>
              <View style={styles.flex}>
                <ThemedText type="smallBold">{h.full_name ?? strings.helpers.noName}</ThemedText>
                {h.id_ending ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {strings.helpers.idEnding(h.id_ending)}
                  </ThemedText>
                ) : null}
              </View>
              <Button
                label={strings.helpers.remove}
                variant="plain"
                loading={removeHelper.isPending && removeHelper.variables === h.user_id}
                onPress={() => removeHelper.mutate(h.user_id)}
              />
            </View>
          ))}
        </View>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {strings.helpers.empty}
        </ThemedText>
      )}
      <TextField
        label={strings.helpers.studentIdLabel}
        value={studentId}
        onChangeText={setStudentId}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <Button
        label={strings.helpers.add}
        variant="secondary"
        disabled={!studentId.trim() || full}
        loading={addHelper.isPending}
        onPress={() => {
          addHelper.mutate(studentId.trim(), {
            onSuccess: () => setStudentId(''),
          });
        }}
      />
      {error ? <Notice tone="danger">{errorMessage(error)}</Notice> : null}
    </View>
  );
}

function OrganizerPanel({
  eventId,
  startsAt,
  endsAt,
  status,
  seatLimit,
  registeredCount,
  waitingCount,
}: {
  eventId: string;
  startsAt: string;
  endsAt: string;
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
  const [beforeEnd] = useState(() => Date.now() < new Date(endsAt).getTime());
  const error = csv.error ?? complete.error ?? cancelEvent.error;
  const to = (screen: 'scan' | 'display' | 'edit' | 'page') => `/event/${eventId}/${screen}` as Href;

  return (
    <View style={styles.panel}>
      <SectionTitle>{strings.organizer.title}</SectionTitle>
      {seatLimit !== null ? (
        <ThemedText type="smallBold">{strings.organizer.seatSummary(registeredCount, seatLimit, waitingCount)}</ThemedText>
      ) : null}
      {editable ? <Button label={strings.scan.open} icon="scan" onPress={() => router.push(to('scan'))} /> : null}
      {editable ? <ListRow icon="screen" label={strings.display.open} detail={strings.display.detail} href={to('display')} /> : null}
      {editable ? <ListRow icon="edit" label={strings.organizer.edit} href={to('edit')} /> : null}
      {/* Stays after the event: the contact can still be removed. */}
      <ListRow icon="edit" label={strings.pageEditor.open} detail={strings.pageEditor.openDetail} href={to('page')} />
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
          <Notice tone={beforeEnd && status === 'published' ? 'warning' : undefined}>
            {beforeEnd && status === 'published' ? strings.complete.confirmEarly : strings.complete.confirm}
          </Notice>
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
      <HelpersSection eventId={eventId} />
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

/** Staff at a computer who have a part in the event get the staff page; `?view=student` skips it. */
export default function EventScreen() {
  const office = use(OfficeLook);
  const { id, view } = useLocalSearchParams<{ id: string; view?: string }>();
  const student = <StudentEvent id={id} />;
  return office && view !== 'student' ? <OfficeEventPage key={id} id={id} fallback={student} /> : student;
}

function StudentEvent({ id }: { id: string }) {
  const wide = useWide();
  const profile = useMyProfile();
  const event = useEvent(id);
  const registration = useMyRegistration(id);
  const register = useRegister();
  const cancel = useCancelRegistration();
  const isOrganizer = useIsEventOrganizer(id).data === true;
  const canCheckIn = useCanCheckIn(id).data === true;
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [needsDetails, setNeedsDetails] = useState(false);
  const questions = useEventQuestions(id);
  const [asking, setAsking] = useState(false);
  const [answers, setAnswers] = useState<Answers>({});
  const [unanswered, setUnanswered] = useState<string[]>([]);
  const dayList = useEventDays(id);
  const manyDays = dayList.data ?? [];
  const days = manyDays.length > 1 ? manyDays : null;

  const data = event.data;
  const title = data?.title ?? '';
  const isRegistered = registration.data?.status === 'registered';
  const isWaiting = registration.data?.status === 'waiting';
  const waitingPosition = useWaitingPosition(id, isWaiting);
  const isCheckedIn = useIsCheckedIn(isRegistered ? registration.data?.id : undefined).data === true;
  const registeredCount = data?.registered_count ?? 0;
  const waitingCount = data?.waiting_count ?? 0;
  const seatLimit = data?.seat_limit ?? null;
  const seatsLeft = seatLimit !== null ? Math.max(0, seatLimit - registeredCount) : null;
  const isFull = seatLimit !== null && seatsLeft === 0;
  const closed = data?.status === 'completed' || data?.status === 'cancelled';
  const mutationError = register.error ?? cancel.error;

  const asked = (questions.data ?? []).filter((q) => !q.archived_at);
  // Not `data!.id`: the React Compiler reads that while drawing, before the event has loaded.
  const registerInput = () =>
    asked.length ? { eventId: id, answers: readAnswers(asked, answers).answers } : id;

  function onRegisterPress() {
    if (!data?.id) return;
    // The host's questions come first; a second press sends them.
    if (asked.length) {
      if (!asking) return setAsking(true);
      const { problems } = readAnswers(asked, answers);
      setUnanswered(problems);
      if (problems.length) return;
    }
    if (!hasRegistrationDetails(profile.data)) {
      setNeedsDetails(true);
      return;
    }
    register.mutate(registerInput(), {
      onError: (err) => {
        if (err instanceof Error && err.message === 'registration_details_missing') {
          setNeedsDetails(true);
        }
      },
    });
  }

  const action =
    data && (isRegistered || isWaiting || !closed) ? (
      <View style={styles.actionInner}>
        {mutationError ? <Notice tone="danger">{errorMessage(mutationError)}</Notice> : null}
        {!isRegistered && !isWaiting && questions.error ? (
          <>
            <Notice tone="danger">{t.questions.failed}</Notice>
            <Button label={strings.common.retry} variant="secondary" onPress={() => void questions.refetch()} />
          </>
        ) : null}
        {!isRegistered && !isWaiting && unanswered.length ? (
          <Notice tone="danger">{unanswered.join(' ')}</Notice>
        ) : null}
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
              disabled={registration.isPending || !questions.data}
              onPress={onRegisterPress}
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
          {data.status === 'pending' ? (
            <Notice tone="warning">{isOrganizer ? strings.organizer.pendingApproval : t.pendingApproval}</Notice>
          ) : null}
          {data.status === 'cancelled' ? <Notice tone="danger">{strings.organizer.cancelled}</Notice> : null}
          {data.status === 'completed' ? <Notice>{strings.complete.completed}</Notice> : null}

          <View style={styles.facts}>
            <Fact
              label={t.whenLabel}
              value={
                days
                  ? `${formatDayRange(days[0].starts_at, days[days.length - 1].starts_at)} · ${t.days.count(days.length)}`
                  : !dayList.data && lastsDays(data.starts_at, data.ends_at)
                    ? formatDayRange(data.starts_at, data.ends_at)
                    : `${formatEventDate(data.starts_at)}, ${t.istTime(formatEventTimeRange(data.starts_at, data.ends_at))}`
              }
            />
            <Fact label={t.whereLabel} value={data.venue ?? ''} />
            {data.organizer_name ? <Fact label={t.hostLabel} value={data.organizer_name} clubId={data.club_id} /> : null}
          </View>

          {(isRegistered || isWaiting) && !closed ? <LateQuestions key={id} eventId={id} /> : null}

          {dayList.error && !dayList.data ? (
            <>
              <Notice tone="danger">{t.days.failed}</Notice>
              <Button label={strings.common.retry} variant="secondary" onPress={() => void dayList.refetch()} />
            </>
          ) : null}

          {days ? (
            <>
              <SectionTitle>{t.days.title}</SectionTitle>
              <EventDays days={days} />
            </>
          ) : null}

          {data.description ? <ThemedText>{data.description}</ThemedText> : null}
          <ThemedText type="heading">{t.going(data.registered_count ?? 0)}</ThemedText>
          {asking && !isRegistered && !isWaiting && !closed ? (
            <RegisterQuestions
              questions={asked}
              values={answers}
              onChange={(next) => {
                setAnswers(next);
                setUnanswered([]);
              }}
            />
          ) : null}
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
          {isRegistered && !closed && !isCheckedIn ? (
            <Button
              label={t.cancel}
              variant="plain"
              loading={cancel.isPending}
              onPress={() => cancel.mutate(data.id!)}
            />
          ) : null}
          {isRegistered && !closed && isCheckedIn ? (
            <Notice tone="success">{strings.tickets.checkedIn}</Notice>
          ) : null}
          <EventPageContent key={`page-${id}`} eventId={id} days={manyDays} />
          {isOrganizer ? (
            <OrganizerPanel
              eventId={data.id!}
              startsAt={data.starts_at}
              endsAt={data.ends_at}
              status={data.status ?? ''}
              seatLimit={seatLimit}
              registeredCount={registeredCount}
              waitingCount={waitingCount}
            />
          ) : canCheckIn ? (
            <View style={styles.panel}>
              <ThemedText type="small">{strings.helpers.helperAccess}</ThemedText>
              <Button
                label={strings.scan.open}
                icon="scan"
                onPress={() => router.push(`/event/${data.id!}/scan` as Href)}
              />
            </View>
          ) : null}
        </>
      ) : null}

      <RegistrationDetailsModal
        visible={needsDetails}
        onClose={() => setNeedsDetails(false)}
        onSaved={() => {
          setNeedsDetails(false);
          if (data?.id) register.mutate(registerInput());
        }}
      />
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
  helpers: { gap: Spacing.two, marginTop: Spacing.two },
  helperList: { gap: Spacing.one },
  helperRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  actionInner: { width: '100%', maxWidth: ReadingWidth, gap: Spacing.two },
  action: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  modalScroll: { flexGrow: 1, padding: Spacing.four, paddingTop: Spacing.five },
  modalInner: { width: '100%', maxWidth: ReadingWidth, alignSelf: 'center', gap: Spacing.three },
});
