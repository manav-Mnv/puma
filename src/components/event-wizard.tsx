// A new event, or a change to one, in four short steps.
import { randomUUID } from 'expo-crypto';
import { router, type Href } from 'expo-router';
import { use, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { DateField, TimeField } from '@/components/date-time-field';
import { Icon } from '@/components/icon';
import { Empty, Fact, NotAllowed, ui } from '@/components/office/ui';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { MenuPaint, Paint } from '@/constants/theme';
import { useDarkMode } from '@/hooks/use-dark-mode';
import { OfficeLook, useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useDepartments } from '@/lib/api/admin';
import { useEventDays, useSetEventDays } from '@/lib/api/days';
import { useCanCreateEvents, useCreateEventDraft, useEvent, useSubmitEvent, useUpdateEvent, type FeedEvent } from '@/lib/api/events';
import type { DayInput, EventDay, EventQuestion, QuestionInput } from '@/lib/api/platform.types';
import { useClubs, useMyApprovedClubs, useMyEvents } from '@/lib/api/portal';
import { useInstitutes, useMyProfile } from '@/lib/api/profile';
import { useEventQuestions, useSetEventQuestions } from '@/lib/api/questions';
import { useMyAdminDepartments, useMyAdminInstitutes, useMyRoles } from '@/lib/api/roles';
import { useSession } from '@/lib/api/session';
import { useIsEventOrganizer } from '@/lib/api/tickets';
import { addDays, formatClock, formatEventDate, istToIso } from '@/lib/datetime';
import { badgeFor, panelFor } from '@/lib/design/badge';
import { cleanQuestion, dayFromRow, dayInput, dayProblems, goesLiveAtOnce, parseSeats, type DayDraft } from '@/lib/event-form';
import { errorMessage, strings } from '@/lib/strings';

const MAX_QUESTIONS = 30;
const MAX_DAYS = 31;

type Props = {
  /** Set to change an event that exists. */
  eventId?: string;
  /** Preselects a club's event, from the club's page. */
  club?: string;
  onAnother?: () => void;
  onDone?: () => void;
};

export function EventWizard({ eventId, ...rest }: Props) {
  return eventId ? <Existing eventId={eventId} {...rest} /> : <Form {...rest} />;
}

/** Reads the event first, and only opens the form for someone who runs it. */
function Existing({ eventId, ...rest }: Props & { eventId: string }) {
  const event = useEvent(eventId);
  const organizer = useIsEventOrganizer(eventId);
  const days = useEventDays(eventId);
  const questions = useEventQuestions(eventId);
  const reads = [event, organizer, days, questions];
  const [opened, setOpened] = useState(false);
  // The form copies what it is given once, so before it opens every read must be fresh and good.
  // Once open, a failed or slow re-read must not throw away what is already typed.
  const error = reads.find((r) => r.error && (!opened || r.data === undefined))?.error;

  if (error) {
    return (
      <>
        <Notice tone="danger">{errorMessage(error)}</Notice>
        <Button label={strings.common.retry} variant="secondary" onPress={() => reads.forEach((r) => void r.refetch())} />
      </>
    );
  }
  if (reads.some((r) => r.isPending || (!opened && r.isFetching && !r.isFetchedAfterMount))) return <SkeletonList />;
  if (!event.data || !organizer.data) return <NotAllowed />;
  if (event.data.status === 'completed' || event.data.status === 'cancelled') {
    return <Notice>{strings.errors.event_not_editable}</Notice>;
  }
  if (!opened) setOpened(true);
  return <Form {...rest} existing={{ event: event.data, days: days.data ?? [], questions: questions.data ?? [] }} />;
}

type Loaded = { event: FeedEvent; days: EventDay[]; questions: EventQuestion[] };
type Host = { key: string; label: string; club_id?: string; department_id?: number; institute_id?: number };
type Draft = {
  title: string;
  description: string;
  venue: string;
  seats: string;
  days: DayDraft[];
  questions: QuestionInput[];
};
type Outcome = 'sent' | 'published' | 'saved' | 'changed' | 'waiting';

const emptyDay: DayDraft = { date: '', start: '', end: '' };

/** The host key of an event that exists; none for a whole-university one. */
const hostKey = (e: FeedEvent) =>
  e.club_id
    ? `club:${e.club_id}`
    : e.department_id
      ? `department:${e.department_id}`
      : e.institute_id
        ? `institute:${e.institute_id}`
        : null;

function draftOf(existing?: Loaded): Draft {
  if (!existing) return { title: '', description: '', venue: '', seats: '', days: [emptyDay], questions: [] };
  const { event, days, questions } = existing;
  const rows = days.length ? days : [{ starts_at: event.starts_at!, ends_at: event.ends_at! }];
  return {
    title: event.title ?? '',
    description: event.description ?? '',
    venue: event.venue ?? '',
    seats: event.seat_limit ? String(event.seat_limit) : '',
    days: rows.map(dayFromRow),
    questions: questions
      .filter((q) => !q.archived_at)
      .map((q) => cleanQuestion({ ...q, help: q.help ?? undefined, options: q.options ?? undefined })),
  };
}

const daysOf = (draft: Draft) => draft.days.map(dayInput).filter((d): d is DayInput => !!d);

/** The areas and clubs this person can host for. */
function useHosts(): { hosts: Host[]; loading: boolean; error: unknown; retry: () => void } {
  const profile = useMyProfile().data;
  const role = profile?.role;
  const canCreate = useCanCreateEvents();
  const clubs = useMyApprovedClubs();
  const allClubs = useClubs();
  const roles = useMyRoles(role === 'ad');
  const departments = useDepartments();
  const institutes = useInstitutes();
  const t = strings.office.create;

  const departmentName = (id: number) => departments.data?.find((d) => d.id === id)?.label ?? t.yourArea;
  const instituteName = (id: number) => institutes.data?.find((i) => i.id === id)?.name ?? t.yourArea;
  const university: Host = { key: 'university', label: t.wholeUniversity };
  const home: Host | null = profile?.department_id
    ? { key: `department:${profile.department_id}`, label: departmentName(profile.department_id), department_id: profile.department_id }
    : profile?.institute_id
      ? { key: `institute:${profile.institute_id}`, label: instituteName(profile.institute_id), institute_id: profile.institute_id }
      : null;

  let areas: Host[] = [];
  if (canCreate) {
    if (role === 'ad') {
      areas = (roles.data ?? [])
        .filter((r) => r.role === 'admin' && r.scope_id && (r.scope_type === 'institute' || r.scope_type === 'department'))
        .map((r) => ({
          key: `${r.scope_type}:${r.scope_id}`,
          label: r.scope_name ?? t.yourArea,
          ...(r.scope_type === 'institute'
            ? { institute_id: Number(r.scope_id) }
            : { department_id: Number(r.scope_id) }),
        }));
      if (!areas.length) areas = [home ?? university];
    } else if (role === 'admin' || role === 'super_admin') {
      areas = home ? [home, university] : [university];
    } else {
      areas = [home ?? university];
    }
  }
  return {
    hosts: [...areas, ...clubs.map((c) => ({ key: `club:${c.id}`, label: c.name, club_id: c.id }))],
    loading: allClubs.isPending || (role === 'ad' && roles.isPending),
    error:
      (allClubs.data === undefined ? allClubs.error : null) ??
      (role === 'ad' && roles.data === undefined ? roles.error : null),
    retry: () => {
      void allClubs.refetch();
      if (role === 'ad') void roles.refetch();
    },
  };
}

function Form({ existing, club, onAnother, onDone }: Omit<Props, 'eventId'> & { existing?: Loaded }) {
  const t = strings.office.create;
  const theme = useTheme();
  const dark = useDarkMode();
  const office = use(OfficeLook);
  const wide = useWide();
  const { session } = useSession();
  const userId = session?.user.id;
  const canCreate = useCanCreateEvents();
  const adminDepartments = useMyAdminDepartments(canCreate).data ?? [];
  const adminInstitutes = useMyAdminInstitutes(canCreate).data ?? [];
  const { hosts, loading, error: hostsError, retry: retryHosts } = useHosts();

  // Made once, so a retry writes the same event again instead of a second one.
  const [id] = useState(() => existing?.event.id ?? randomUUID());
  const create = useCreateEventDraft();
  const setDays = useSetEventDays(id);
  const update = useUpdateEvent(id);
  const setQuestions = useSetEventQuestions(id);
  const submit = useSubmitEvent();

  const [draft, setDraft] = useState(() => draftOf(existing));
  const [picked, setPicked] = useState<string | null>(null);
  const [created, setCreated] = useState(!!existing);
  // A repeated create returns the first row, so the host cannot change after the first try.
  const [locked, setLocked] = useState(false);
  const [step, setStep] = useState(0);
  const [problems, setProblems] = useState<string[]>([]);
  const [question, setQuestion] = useState('');
  const [failure, setFailure] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [status, setStatus] = useState(existing?.event.status ?? 'draft');
  const [copyId, setCopyId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const running = useRef(false);
  const tried = useRef(false);
  // What the server already holds; null when we cannot be sure.
  const storedDays = useRef(existing?.days.length ? JSON.stringify(daysOf(draftOf(existing))) : null);
  const storedQuestions = useRef<string | null>(JSON.stringify(draftOf(existing).questions));

  const mine = useMyEvents();
  const oldEvents = (mine.data ?? []).filter((e) => e.status === 'completed').slice(0, 3);
  const copyDays = useEventDays(copyId ?? '');
  const copyQuestions = useEventQuestions(copyId ?? '');
  // The days and questions of an old event arrive a moment after the choice.
  if (copyId && copied !== copyId && copyDays.data && copyQuestions.data) {
    setCopied(copyId);
    setDraft((now) => ({
      ...now,
      days: copyDays.data.length
        ? copyDays.data.map((row) => ({ ...dayFromRow(row), date: '', saved: undefined }))
        : now.days,
      questions: copyQuestions.data
        .filter((q) => !q.archived_at)
        .map((q) =>
          cleanQuestion({ ...q, id: randomUUID(), help: q.help ?? undefined, options: q.options ?? undefined }),
        ),
    }));
  }

  // Asked to host for a club this person cannot: nobody is chosen for them.
  const clubGone = !existing && !picked && !!club && !hosts.some((h) => h.club_id === club);
  const host = clubGone
    ? null
    : (hosts.find((h) => h.key === picked) ?? hosts.find((h) => h.club_id && h.club_id === club) ?? hosts[0] ?? null);
  const savedKey = existing ? hostKey(existing.event) : null;
  const hostName = existing
    ? existing.event.organizer_name ||
      (savedKey ? (hosts.find((h) => h.key === savedKey)?.label ?? t.yourArea) : t.wholeUniversity)
    : (host?.label ?? '');
  const open = status === 'published';
  const waiting = status === 'pending';
  const atOnce = existing
    ? goesLiveAtOnce({
        clubId: existing.event.club_id,
        mine: existing.event.creator_id === userId,
        departmentId: existing.event.department_id,
        instituteId: existing.event.institute_id,
        adminDepartments,
        adminInstitutes,
      })
    : goesLiveAtOnce({
        clubId: host?.club_id,
        mine: true,
        departmentId: host?.department_id,
        instituteId: host?.institute_id,
        adminDepartments,
        adminInstitutes,
      });

  const set = (patch: Partial<Draft>) => {
    setDraft((now) => ({ ...now, ...patch }));
    setProblems([]);
    setFailure(null);
  };
  const setDay = (i: number, patch: Partial<DayDraft>) =>
    set({ days: draft.days.map((d, j) => (i === j ? { ...d, ...patch } : d)) });

  /** The draft with whatever is still typed in the question box, or what is wrong with it. */
  const withTypedQuestion = (): Draft | string => {
    const label = question.trim();
    if (!label) return draft;
    if (label.length < 2) return t.needQuestion;
    if (draft.questions.length >= MAX_QUESTIONS) return t.tooMany;
    const next = {
      ...draft,
      questions: [...draft.questions, { id: randomUUID(), kind: 'short_text' as const, label, required: false }],
    };
    setDraft(next);
    setQuestion('');
    return next;
  };
  const addQuestion = () => {
    const next = withTypedQuestion();
    setProblems(typeof next === 'string' ? [next] : []);
  };

  /** What is still missing on a step, in words. */
  const missing = (d: Draft, at: number): string[] => {
    if (at === 0) {
      return [
        d.title.trim().length < 3 && t.needName,
        !d.description.trim() && t.needAbout,
        clubGone && t.needHost,
      ].filter((x) => x !== false);
    }
    if (at === 1) {
      const words = { date: t.needDate, time: t.needTime, twice: t.twice, order: t.order, past: t.past };
      return [...dayProblems(d.days).map((p) => words[p]), ...(d.venue.trim().length < 2 ? [t.needPlace] : [])];
    }
    if (at === 2) {
      const seats = parseSeats(d.seats);
      if (seats === undefined) return [t.needSeats];
      const taken = existing?.event.registered_count ?? 0;
      return seats !== null && seats < taken ? [strings.errors.seat_limit_below_registered] : [];
    }
    return [];
  };

  const go = (to: number) => {
    const next = step === 2 ? withTypedQuestion() : draft;
    if (typeof next === 'string') return setProblems([next]);
    // Forward only past steps that are complete; back is always free.
    for (let i = 0; i < to; i++) {
      const list = missing(next, i);
      if (to > step && list.length) {
        setStep(i);
        setProblems(list);
        return;
      }
    }
    setProblems([]);
    setStep(to);
  };

  const save = async (send: boolean) => {
    if (running.current) return;
    const next = withTypedQuestion();
    if (typeof next === 'string') {
      setStep(2);
      return setProblems([next]);
    }
    // A draft needs only a name, a day and a place; sending needs everything.
    for (let i = 0; i < 3; i++) {
      const list = missing(next, i).filter((word) => send || word !== t.needAbout);
      if (list.length) {
        setStep(i);
        return setProblems(list);
      }
    }
    const days = daysOf(next);
    const info = {
      title: next.title.trim(),
      description: next.description.trim(),
      venue: next.venue.trim(),
      starts_at: days[0].starts_at,
      ends_at: days[days.length - 1].ends_at,
      seat_limit: parseSeats(next.seats),
    };
    const daysJson = JSON.stringify(days);
    const questions = next.questions.map(cleanQuestion);
    const questionsJson = JSON.stringify(questions);

    running.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const retry = tried.current;
      tried.current = true;
      let now = status;
      if (!created) {
        setLocked(true);
        if (host) setPicked(host.key);
        const row = await create.mutateAsync({
          id,
          ...info,
          ...(host?.club_id ? { club_id: host.club_id } : {}),
          ...(host?.department_id ? { department_id: host.department_id } : {}),
          ...(host?.institute_id ? { institute_id: host.institute_id } : {}),
        });
        setCreated(true);
        now = row.status;
      }
      // Days go first: the event's own times then already match them, so the
      // database never has to bend the days to fit a new start or end.
      if (storedDays.current !== daysJson) {
        storedDays.current = null;
        await setDays.mutateAsync(days);
        storedDays.current = daysJson;
      }
      // A create that is repeated returns the old row unchanged, so always write the texts again.
      if (existing || retry) now = (await update.mutateAsync(info)).status;
      if (storedQuestions.current !== questionsJson) {
        storedQuestions.current = null;
        await setQuestions.mutateAsync(questions);
        storedQuestions.current = questionsJson;
      }
      if (send && (now === 'draft' || now === 'rejected')) now = (await submit.mutateAsync(id)).status;
      setStatus(now);
      const wasNew = !existing;
      if (now === 'published') setOutcome(wasNew || status !== 'published' ? 'published' : 'changed');
      else if (now === 'pending') setOutcome(!wasNew && status === 'pending' ? 'waiting' : 'sent');
      else setOutcome('saved');
      onDone?.();
    } catch (error) {
      setFailure(error);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  if (outcome) {
    const words = {
      sent: [t.sent, office ? t.sentBody : t.sentBodyPhone],
      published: [t.published, t.publishedBody],
      saved: [t.saved, office ? t.savedBody : t.savedBodyPhone],
      changed: [t.changed, t.changedBody],
      waiting: [t.changed, t.waitingBody],
    }[outcome];
    return (
      <Empty title={words[0]} body={words[1]}>
        <View style={ui.wrap}>
          <Button
            label={office ? t.see : t.seeEvent}
            onPress={() => router.navigate((office ? '/' : `/event/${id}`) as Href)}
          />
          {onAnother ? <Button label={t.another} variant="secondary" onPress={onAnother} /> : null}
        </View>
      </Empty>
    );
  }

  if (loading) return <SkeletonList />;
  if (!existing && hostsError) {
    return (
      <>
        <Notice tone="danger">{errorMessage(hostsError)}</Notice>
        <Button label={strings.common.retry} variant="secondary" onPress={retryHosts} />
      </>
    );
  }

  const canDraft = !open && !waiting;
  const draftReady = draft.title.trim().length >= 3 && !missing(draft, 1).length;
  const paint = MenuPaint[dark ? 'dark' : 'light'];
  const line = { borderColor: theme.border };

  return (
    <>
      {existing?.event.status === 'rejected' && existing.event.remarks ? (
        <Notice tone="warning">{t.sentBackNote(existing.event.remarks)}</Notice>
      ) : null}
      {existing && open ? (
        <>
          <Notice>{strings.organizer.editNote}</Notice>
          {atOnce ? null : <Notice tone="warning">{t.sendsBack}</Notice>}
        </>
      ) : null}

      <View style={[styles.steps, line]}>
        {t.steps.map((label, i) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={t.step(i + 1, label)}
            accessibilityState={{ selected: i === step }}
            onPress={() => go(i)}
            style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
            <View
              style={[
                styles.number,
                { borderColor: theme.fieldBorder },
                i === step && styles.numberNow,
                i < step && { backgroundColor: paint.chosen, borderColor: paint.chosen },
              ]}>
              {i < step ? (
                <Icon name="check" size={18} color={paint.onChosen} />
              ) : (
                <ThemedText type="smallBold" style={i === step && styles.onYellow}>
                  {i + 1}
                </ThemedText>
              )}
            </View>
            <ThemedText style={i === step ? ui.bold : null}>{label}</ThemedText>
          </Pressable>
        ))}
      </View>

      <View style={styles.split}>
        <View style={[ui.form, ui.flex]}>
          {step === 0 ? (
            <>
              {!existing && !created && oldEvents.length ? (
                <View style={styles.tight}>
                  <ChipGroup
                    label={t.copy}
                    options={oldEvents.map((e) => ({ value: e.id!, label: e.title! }))}
                    value={copyId}
                    onChange={(from) => {
                      const source = oldEvents.find((e) => e.id === from);
                      if (!source) return;
                      setCopyId(from);
                      const key = hostKey(source);
                      if (!locked && hosts.some((h) => h.key === key)) setPicked(key);
                      setCopied(null);
                      set({
                        title: source.title ?? '',
                        description: source.description ?? '',
                        venue: source.venue ?? '',
                        seats: source.seat_limit ? String(source.seat_limit) : '',
                      });
                    }}
                  />
                  <ThemedText type="small" themeColor="textSecondary">
                    {t.copyHint}
                  </ThemedText>
                  {copyDays.error || copyQuestions.error ? (
                    <>
                      <Notice tone="danger">{errorMessage(copyDays.error ?? copyQuestions.error)}</Notice>
                      <Button
                        label={strings.common.retry}
                        variant="secondary"
                        onPress={() => {
                          void copyDays.refetch();
                          void copyQuestions.refetch();
                        }}
                      />
                    </>
                  ) : null}
                </View>
              ) : null}
              <TextField
                label={t.name}
                placeholder={t.namePlaceholder}
                maxLength={120}
                value={draft.title}
                onChangeText={(title) => set({ title })}
              />
              <TextField
                label={t.about}
                placeholder={t.aboutPlaceholder}
                multiline
                style={styles.multiline}
                maxLength={5000}
                value={draft.description}
                onChangeText={(description) => set({ description })}
              />
              {clubGone ? <Notice tone="warning">{t.clubGone}</Notice> : null}
              {created || locked || (hosts.length < 2 && !clubGone) ? (
                hostName ? (
                  <View style={ui.wrap}>
                    <Fact label={t.host}>{hostName}</Fact>
                  </View>
                ) : null
              ) : (
                <ChipGroup
                  label={t.host}
                  options={hosts.map((h) => ({ value: h.key, label: h.label }))}
                  value={host?.key ?? null}
                  onChange={setPicked}
                />
              )}
            </>
          ) : null}

          {step === 1 ? (
            <>
              {draft.days.map((d, i) => (
                <View key={i} style={styles.day}>
                  {draft.days.length > 1 ? (
                    <View style={ui.row}>
                      <ThemedText type="heading" style={ui.flex}>
                        {t.day(i + 1)}
                      </ThemedText>
                      <Button
                        label={t.remove}
                        accessibilityLabel={t.removeDay(i + 1)}
                        variant="plain"
                        onPress={() => set({ days: draft.days.filter((_, j) => j !== i) })}
                      />
                    </View>
                  ) : null}
                  <DateField label={t.date} value={d.date} onChange={(date) => setDay(i, { date })} />
                  <View style={styles.times}>
                    <View style={styles.time}>
                      <TimeField label={t.start} value={d.start} onChange={(start) => setDay(i, { start })} />
                    </View>
                    <View style={styles.time}>
                      <TimeField label={t.end} value={d.end} onChange={(end) => setDay(i, { end })} />
                    </View>
                  </View>
                  <ThemedText type="small" themeColor="textSecondary">
                    {d.start && d.end && d.end <= d.start ? strings.create.overnightNote : strings.create.timezoneNote}
                  </ThemedText>
                </View>
              ))}
              {draft.days.length < MAX_DAYS ? (
                <Button
                  label={t.addDay}
                  icon="plus"
                  variant="secondary"
                  style={styles.left}
                  onPress={() => {
                    const last = draft.days[draft.days.length - 1];
                    set({
                      days: [
                        ...draft.days,
                        { date: last.date ? addDays(last.date, 1) : '', start: last.start, end: last.end },
                      ],
                    });
                  }}
                />
              ) : null}
              <TextField
                label={t.venue}
                placeholder={t.venuePlaceholder}
                maxLength={200}
                value={draft.venue}
                onChangeText={(venue) => set({ venue })}
              />
            </>
          ) : null}

          {step === 2 ? (
            <>
              <TextField
                label={t.seats}
                hint={t.seatsHint}
                keyboardType="number-pad"
                value={draft.seats}
                onChangeText={(seats) => set({ seats })}
              />
              <View style={styles.tight}>
                <ThemedText type="heading">{t.questions}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {t.questionsHint}
                </ThemedText>
              </View>
              {draft.questions.map((q) => (
                <View key={q.id} style={[styles.question, line]}>
                  <View style={ui.row}>
                    <ThemedText style={ui.flex}>{q.label}</ThemedText>
                    <Button
                      label={t.remove}
                      accessibilityLabel={t.removeQuestion(q.label)}
                      variant="plain"
                      onPress={() => set({ questions: draft.questions.filter((x) => x.id !== q.id) })}
                    />
                  </View>
                  {q.kind === 'short_text' ? (
                    <ChipGroup
                      label={t.answerFor(q.label)}
                      hideLabel
                      options={[
                        { value: 'required', label: t.required },
                        { value: 'optional', label: t.optional },
                      ]}
                      value={q.required ? 'required' : 'optional'}
                      onChange={(value) =>
                        set({
                          questions: draft.questions.map((x) =>
                            x.id === q.id ? { ...x, required: value === 'required' } : x,
                          ),
                        })
                      }
                    />
                  ) : (
                    <ThemedText type="small" themeColor="textSecondary">
                      {t.keptKind}
                    </ThemedText>
                  )}
                </View>
              ))}
              {draft.questions.length < MAX_QUESTIONS ? (
                <View style={styles.tight}>
                  <TextField
                    label={t.question}
                    placeholder={t.questionPlaceholder}
                    maxLength={300}
                    value={question}
                    onChangeText={(text) => {
                      setQuestion(text);
                      setProblems([]);
                    }}
                    onSubmitEditing={addQuestion}
                  />
                  <Button label={t.addQuestion} variant="secondary" style={styles.left} onPress={addQuestion} />
                </View>
              ) : null}
            </>
          ) : null}

          {step === 3 ? (
            <>
              <ThemedText type="subtitle">{t.check}</ThemedText>
              <Check label={t.steps[0]} onChange={() => go(0)}>
                <Fact label={t.name}>{draft.title}</Fact>
                <Fact label={t.host}>{hostName}</Fact>
                <Fact label={t.about}>{draft.description}</Fact>
              </Check>
              <Check label={t.steps[1]} onChange={() => go(1)}>
                <Fact label={t.when}>{draft.days.map(dayWords).join('; ')}</Fact>
                <Fact label={t.where}>{draft.venue}</Fact>
              </Check>
              <Check label={t.steps[2]} onChange={() => go(2)}>
                <Fact label={t.seatsLine}>{draft.seats.trim() || t.noLimit}</Fact>
                <Fact label={t.questionsLine}>
                  {draft.questions.map((q) => `${q.label} (${q.required ? t.required : t.optional})`).join(', ') ||
                    t.noQuestions}
                </Fact>
              </Check>
              {waiting ? null : (
                <ThemedText>{open ? (atOnce ? t.keeps : t.sendsBack) : atOnce ? t.goesOut : t.goesTo}</ThemedText>
              )}
            </>
          ) : null}

          {problems.length ? <Notice tone="danger">{[t.missing, ...problems].join(' ')}</Notice> : null}
          {failure ? <Notice tone="danger">{errorMessage(failure)}</Notice> : null}

          <View style={ui.wrap}>
            {step < 3 ? (
              <Button label={t.next} disabled={busy} style={styles.main} onPress={() => go(step + 1)} />
            ) : (
              <Button
                label={!canDraft ? t.save : atOnce ? t.publish : t.send}
                loading={busy}
                disabled={busy}
                style={styles.main}
                onPress={() => void save(canDraft)}
              />
            )}
            {step > 0 ? <Button label={t.back} variant="secondary" disabled={busy} onPress={() => go(step - 1)} /> : null}
            {canDraft && draftReady ? (
              <Button label={t.draft} variant="plain" disabled={busy} onPress={() => void save(false)} />
            ) : null}
          </View>
        </View>
        {wide ? <Preview draft={draft} host={hostName} /> : null}
      </View>
    </>
  );
}

const dayName = (date: string) => formatEventDate(istToIso(date, '12:00') ?? '');

function dayWords(day: DayDraft) {
  if (!day.date) return strings.office.create.previewDate;
  if (!day.start || !day.end) return dayName(day.date);
  return `${dayName(day.date)}, ${formatClock(day.start)} – ${formatClock(day.end)}`;
}

function Check({ label, onChange, children }: { label: string; onChange: () => void; children: ReactNode }) {
  const t = strings.office.create;
  const theme = useTheme();
  return (
    <View style={[styles.check, { borderColor: theme.border }]}>
      <View style={[ui.flex, styles.facts]}>{children}</View>
      <Button label={t.edit} accessibilityLabel={t.editStep(label)} variant="secondary" onPress={onChange} />
    </View>
  );
}

/** The poster students get, filling in as you type. */
function Preview({ draft, host }: { draft: Draft; host: string }) {
  const t = strings.office.create;
  const title = draft.title.trim() || t.previewTitle;
  return (
    <View style={styles.preview}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.preview}
      </ThemedText>
      <View style={styles.card}>
        <View style={[styles.poster, { backgroundColor: panelFor(title) }]}>
          <Badge badge={badgeFor(title)} size={140} />
        </View>
        <View style={styles.words}>
          <ThemedText type="heading" style={styles.onYellow}>
            {title}
          </ThemedText>
          <ThemedText type="small" style={[ui.medium, styles.onYellow]}>
            {dayWords(draft.days[0])}
          </ThemedText>
          <ThemedText type="small" style={styles.onYellow}>
            {draft.venue.trim() || t.previewPlace}
          </ThemedText>
          <ThemedText type="small" style={styles.onYellow}>
            {host}
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  multiline: { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' },
  steps: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: 4, borderBottomWidth: 1, paddingBottom: 18 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  number: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  numberNow: { backgroundColor: Paint.yellow, borderColor: Paint.ink },
  onYellow: { color: Paint.ink },
  pressed: { opacity: 0.6 },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: 56 },
  tight: { gap: 8 },
  left: { alignSelf: 'flex-start' },
  day: { gap: 14 },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' },
  time: { flex: 1, minWidth: 150 },
  question: { gap: 8, borderBottomWidth: 1, paddingBottom: 12 },
  main: { minWidth: 150 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 16, borderBottomWidth: 1, paddingBottom: 18 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  preview: { width: 290, gap: 10 },
  card: { backgroundColor: Paint.yellow, borderRadius: 34, padding: 12 },
  poster: { height: 210, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  words: { paddingHorizontal: 10, paddingTop: 16, paddingBottom: 12, gap: 4 },
});
