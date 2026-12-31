import { Link, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import {
  EventAgendaSection,
  EventContactSection,
  EventFaqSection,
  EventMetaTags,
  EventQuestionsModal,
  EventScheduleSection,
  EventSpeakersSection,
  EventTeamSection,
} from '@/components/event-detail-sections';
import { ListRow } from '@/components/list-row';
import { SAMPLES_ENABLED, findSampleEvent } from '@/components/sample-t51-data';
import { Notice, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { StagePage, StageTitle } from '@/components/stage-page';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VerifiedBadge } from '@/components/verified-badge';
import { ReadingWidth, Spacing } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';
import { useCompleteEvent } from '@/lib/api/certificates';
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
import {
  useAnswerEventQuestions,
  useEventQuestions,
  useMyPendingQuestions,
  type Answers,
  type EventQuestion,
} from '@/lib/api/questions';
import {
  useAddEventHelper,
  useCanCheckIn,
  useEventHelpers,
  useIsEventOrganizer,
  useRemoveEventHelper,
} from '@/lib/api/tickets';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { shareEvent } from '@/lib/share-event';
import { errorMessage, strings } from '@/lib/strings';
import { t51Strings } from '@/lib/strings/t51';
import { isValidPhone } from '@/lib/validation/student-id';

const t = strings.events;
const o = strings.onboarding;
const d = t51Strings.eventDetail;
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
  const to = (screen: 'scan' | 'display' | 'edit') => `/event/${eventId}/${screen}` as Href;

  return (
    <View style={styles.panel}>
      <SectionTitle>{strings.organizer.title}</SectionTitle>
      {seatLimit !== null ? (
        <ThemedText type="smallBold">{strings.organizer.seatSummary(registeredCount, seatLimit, waitingCount)}</ThemedText>
      ) : null}
      {editable ? <Button label={strings.scan.open} icon="scan" onPress={() => router.push(to('scan'))} /> : null}
      {editable ? <ListRow icon="screen" label={strings.display.open} detail={strings.display.detail} href={to('display')} /> : null}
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

function toModalQuestion(
  q: Pick<EventQuestion, 'id' | 'kind' | 'label' | 'help' | 'options' | 'required'>,
  addedLate = false,
) {
  return {
    id: q.id,
    type: q.kind,
    label: q.label,
    help: q.help ?? undefined,
    options: q.options ?? undefined,
    required: q.required,
    addedLate,
  };
}

/** Blank answers are left out, so an untouched optional question is not sent. */
function filledAnswers(answers: Record<string, string | string[] | boolean>): Answers {
  return Object.fromEntries(
    Object.entries(answers)
      .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value] as const)
      .filter(([, value]) => (Array.isArray(value) ? value.length > 0 : value !== '' && value !== false)),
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
  const isSampleRoute = !id || id.startsWith('sample-');
  const sample = SAMPLES_ENABLED ? findSampleEvent(id) : undefined;
  const liveId = isSampleRoute ? undefined : id;
  const wide = useWide();
  const profile = useMyProfile();
  const event = useEvent(liveId);
  const registration = useMyRegistration(liveId);
  const register = useRegister();
  const cancel = useCancelRegistration();
  const isOrganizer = useIsEventOrganizer(liveId).data === true;
  const canCheckIn = useCanCheckIn(liveId).data === true;
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [needsDetails, setNeedsDetails] = useState(false);
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [sampleRegistered, setSampleRegistered] = useState(false);
  const [sampleAnswers, setSampleAnswers] = useState<Record<string, string | string[] | boolean> | null>(null);
  const [sampleWaitlistPosition, setSampleWaitlistPosition] = useState<number | null>(null);
  const [hiddenPhoneIds, setHiddenPhoneIds] = useState<Record<string, boolean>>({});

  const isSignedIn = Boolean(profile.data?.id);
  const data = event.data;
  const title = sample ? sample.title : (data?.title ?? '');
  const isRegistered = registration.data?.status === 'registered';
  const isWaiting = registration.data?.status === 'waiting';
  const waitingPosition = useWaitingPosition(liveId, isWaiting);
  const isCheckedIn = useIsCheckedIn(isRegistered ? registration.data?.id : undefined).data === true;
  const eventQuestions = useEventQuestions(liveId ?? '');
  const questions = (eventQuestions.data ?? []).filter((q) => !q.archived_at);
  const questionsFailed = eventQuestions.isError;
  // Never register before we know what the event asks.
  const questionsUnknown = questionsFailed || !eventQuestions.data;
  // Answers waiting for the student to add their registration details.
  const [heldAnswers, setHeldAnswers] = useState<Answers | null>(null);
  const [lateOpen, setLateOpen] = useState(false);
  const pending = useMyPendingQuestions(liveId ?? '');
  const answerQuestions = useAnswerEventQuestions(liveId ?? '');
  const pendingQuestions = pending.data ?? [];
  const registeredCount = data?.registered_count ?? 0;
  const waitingCount = data?.waiting_count ?? 0;
  const seatLimit = data?.seat_limit ?? null;
  const seatsLeft = seatLimit !== null ? Math.max(0, seatLimit - registeredCount) : null;
  const isFull = seatLimit !== null && seatsLeft === 0;
  const closed = data?.status === 'completed' || data?.status === 'cancelled';
  const mutationError = register.error ?? cancel.error;

  const sampleSeatLimit = sample?.seat_limit ?? null;
  const sampleSeatsLeft =
    sample && sampleSeatLimit !== null
      ? Math.max(0, sampleSeatLimit - sample.registered_count - (sampleRegistered ? 1 : 0))
      : null;
  const sampleIsFull = Boolean(sample && sampleSeatLimit !== null && sampleSeatsLeft === 0);
  const sampleIsWaiting = sampleWaitlistPosition !== null;

  function onRegisterPress() {
    if (sample) {
      setQuestionsOpen(true);
      return;
    }
    if (!data?.id) return;
    if (!hasRegistrationDetails(profile.data)) {
      setNeedsDetails(true);
      return;
    }
    startRegistration();
  }

  function startRegistration() {
    if (questions.length) {
      register.reset();
      setQuestionsOpen(true);
    } else {
      submitRegistration();
    }
  }

  function submitRegistration(answers?: Answers) {
    if (!data?.id) return;
    register.mutate(answers ? { eventId: data.id, answers } : data.id, {
      onSuccess: () => {
        setQuestionsOpen(false);
        setHeldAnswers(null);
      },
      onError: (err) => {
        const code = err instanceof Error ? err.message : '';
        if (code === 'registration_details_missing') {
          setQuestionsOpen(false);
          setHeldAnswers(answers ?? null);
          setNeedsDetails(true);
        } else if (code === 'answers_required' || code === 'invalid_answer') {
          // The organizer may have changed the questions since they loaded.
          void eventQuestions.refetch().then((result) => {
            if (result.data?.some((q) => !q.archived_at)) setQuestionsOpen(true);
          });
        }
      },
    });
  }

  function toggleOwnPhone(memberId: string) {
    setHiddenPhoneIds((prev) => ({ ...prev, [memberId]: !prev[memberId] }));
  }

  const sampleAction = sample ? (
    <View style={styles.actionInner}>
      <View style={styles.action}>
        <View style={styles.flex}>
          {sampleRegistered ? (
            <ThemedText style={styles.factValue} accessibilityRole="alert">
              {d.sampleRegistered}
            </ThemedText>
          ) : sampleIsWaiting ? (
            <ThemedText style={styles.factValue} accessibilityRole="alert">
              {t.onWaitlist(sampleWaitlistPosition)}
            </ThemedText>
          ) : sampleSeatsLeft !== null ? (
            <ThemedText style={styles.factValue}>
              {sampleIsFull ? t.full : t.seatsLeft(sampleSeatsLeft)}
            </ThemedText>
          ) : null}
          <ThemedText type="small">
            {sampleIsWaiting ? t.waitlistHint : sampleRegistered ? d.sampleRegisteredNote : t.winBadge}
          </ThemedText>
        </View>
        {sampleRegistered ? (
          <Button label={d.viewSamplePass} icon="ticket" onPress={() => router.push('/tickets')} />
        ) : sampleIsWaiting ? (
          <Button
            label={t.leaveWaitlist}
            variant="secondary"
            onPress={() => setSampleWaitlistPosition(null)}
          />
        ) : (
          <Button
            label={sampleIsFull ? t.joinWaitlist : t.register}
            onPress={onRegisterPress}
          />
        )}
      </View>
    </View>
  ) : null;

  const liveAction =
    data && (isRegistered || isWaiting || !closed) ? (
      <View style={styles.actionInner}>
        {mutationError ? <Notice tone="danger">{errorMessage(mutationError)}</Notice> : null}
        {!isRegistered && !isWaiting && questionsFailed ? (
          <>
            <Notice tone="danger">{d.questionsLoadFailed}</Notice>
            <Button label={d.retry} variant="secondary" onPress={() => void eventQuestions.refetch()} />
          </>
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
              disabled={registration.isPending || questionsUnknown}
              onPress={onRegisterPress}
            />
          )}
        </View>
      </View>
    ) : null;

  const action = sample ? sampleAction : liveAction;

  return (
    <StagePage title={title} action={action}>
      {sample ? (
        <>
          {/* 1. Cover/badge stage & name */}
          <StageTitle>{sample.title}</StageTitle>
          <View style={styles.badgeLine}>
            {sample.is_verified ? <VerifiedBadge /> : null}
            <EventMetaTags dayCount={sample.days.length} guestsAllowed={sample.guestsAllowed} />
          </View>
          <Notice tone="info">{d.sampleNotice}</Notice>

          {/* 2. Dates, venue & tappable map link */}
          <EventScheduleSection
            days={sample.days}
            venue={sample.venue}
            mapUrl={sample.mapUrl}
            organizerName={sample.clubName}
            instituteName={sample.instituteName}
            departmentName={sample.departmentName}
            guestsAllowed={sample.guestsAllowed}
          />

          {/* 3. Clash warning & Register button */}
          {sample.clashesWithTitle ? (
            <Notice tone="warning">{`${d.clashTitle}: ${d.clashBody(sample.clashesWithTitle)}`}</Notice>
          ) : null}
          <ThemedText type="heading">{t.going(sample.registered_count + (sampleRegistered ? 1 : 0))}</ThemedText>
          {wide ? sampleAction : null}
          {sampleRegistered ? (
            <Button
              label={d.sampleCancel}
              variant="plain"
              onPress={() => {
                setSampleRegistered(false);
                setSampleAnswers(null);
              }}
            />
          ) : null}
          {sampleAnswers && (sampleRegistered || sampleIsWaiting) ? (
            <Notice tone="success">{d.sampleAnswersSaved(Object.keys(sampleAnswers).length)}</Notice>
          ) : null}
          <Button
            label={t.share}
            icon="share"
            variant="secondary"
            onPress={() =>
              shareEvent(sample.id, sample.title)
                .then((how) => setShareNote(how === 'copied' ? t.linkCopied : null))
                .catch(() => setShareNote(null))
            }
          />
          {shareNote ? <Notice tone="success">{shareNote}</Notice> : null}

          {/* 4. About */}
          <SectionTitle>{d.aboutTitle}</SectionTitle>
          <ThemedText>{sample.description}</ThemedText>

          {/* 5. Agenda */}
          <EventAgendaSection days={sample.days} agenda={sample.agenda} />

          {/* 6. Speakers */}
          <EventSpeakersSection speakers={sample.speakers} />

          {/* 7. Who is running this (phone privacy enforced) */}
          <EventTeamSection
            team={sample.team}
            isSignedIn={isSignedIn}
            isRegistered={sampleRegistered}
            hiddenPhoneIds={hiddenPhoneIds}
            onToggleOwnPhone={toggleOwnPhone}
          />

          {/* 8. FAQ */}
          <EventFaqSection faqs={sample.faqs} />

          {/* 9. Contact */}
          <EventContactSection contact={sample.contact} />

          {questionsOpen ? <EventQuestionsModal
            visible
            eventTitle={sample.title}
            questions={sample.questions}
            clashesWithTitle={sample.clashesWithTitle}
            onClose={() => setQuestionsOpen(false)}
            onSubmit={(answers) => {
              setQuestionsOpen(false);
              setSampleAnswers(answers);
              if (sampleIsFull) {
                setSampleWaitlistPosition(sample.waiting_count + 1);
              } else {
                setSampleRegistered(true);
              }
            }}
          /> : null}
        </>
      ) : isSampleRoute ? (
        <Notice>{t.notFound}</Notice>
      ) : (
        <>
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
                  value={`${formatEventDate(data.starts_at)}, ${t.istTime(formatEventTimeRange(data.starts_at, data.ends_at))}`}
                />
                <Fact label={t.whereLabel} value={data.venue ?? ''} />
                {data.organizer_name ? (
                  <Fact label={t.hostLabel} value={data.organizer_name} clubId={data.club_id} />
                ) : null}
              </View>

              {wide ? liveAction : null}
              {(isRegistered || isWaiting) && !closed && pending.isError ? (
                <>
                  <Notice tone="danger">{d.pendingLoadFailed}</Notice>
                  <Button label={d.retry} variant="secondary" onPress={() => void pending.refetch()} />
                </>
              ) : null}
              {(isRegistered || isWaiting) && !closed && pendingQuestions.length ? (
                <>
                  <Notice tone="warning">{d.pendingQuestions}</Notice>
                  <Button
                    label={d.answerQuestions}
                    onPress={() => {
                      answerQuestions.reset();
                      setLateOpen(true);
                    }}
                  />
                </>
              ) : null}
              {data.description ? <ThemedText>{data.description}</ThemedText> : null}
              <ThemedText type="heading">{t.going(data.registered_count ?? 0)}</ThemedText>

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

          {questionsOpen ? (
            <EventQuestionsModal
              visible
              eventTitle={title}
              questions={questions.map((q) => toModalQuestion(q))}
              serverError={register.error ? errorMessage(register.error) : null}
              submitting={register.isPending}
              onClose={() => setQuestionsOpen(false)}
              onSubmit={(answers) => {
                if (!register.isPending) submitRegistration(filledAnswers(answers));
              }}
            />
          ) : null}
          {lateOpen ? (
            <EventQuestionsModal
              visible
              eventTitle={title}
              questions={pendingQuestions.map((q) => toModalQuestion({ ...q, id: q.question_id }, true))}
              body={d.pendingModalBody}
              submitLabel={d.submitAnswers}
              serverError={answerQuestions.error ? errorMessage(answerQuestions.error) : null}
              submitting={answerQuestions.isPending}
              onClose={() => setLateOpen(false)}
              onSubmit={(answers) => {
                if (answerQuestions.isPending) return;
                answerQuestions.mutate(filledAnswers(answers), { onSuccess: () => setLateOpen(false) });
              }}
            />
          ) : null}

          <RegistrationDetailsModal
            visible={needsDetails}
            onClose={() => setNeedsDetails(false)}
            onSaved={() => {
              setNeedsDetails(false);
              if (heldAnswers) submitRegistration(heldAnswers);
              else startRegistration();
            }}
          />
        </>
      )}
    </StagePage>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  badgeLine: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, alignItems: 'center' },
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
