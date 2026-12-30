import { useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { ChipGroup } from '@/components/chip-group';
import { DateField, TimeField } from '@/components/date-time-field';
import { Icon } from '@/components/icon';
import {
  SAMPLE_CERTIFICATE_ROSTER,
  SAMPLE_HOSTS,
  SAMPLE_MANAGED_EVENTS,
  SAMPLE_TEAM_ROSTER,
  type CertificateOverride,
  type QuestionType,
  type SampleAgendaItem,
  type SampleCertificateAttendee,
  type SampleDayRow,
  type SampleEventStatus,
  type SampleManagedEvent,
  type SampleQuestion,
  type SampleSpeaker,
  type SampleTeamMember,
  type SampleTeamRole,
} from '@/components/sample-t50-data';
import { Card, Notice, SectionTitle } from '@/components/screen';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { addDays, istToday, toIstParts } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { t50 } from '@/lib/strings/t50';

type SetupTab = (typeof t50.setup.tabs)[number]['value'];

const DEFAULT_HELPER_LIMIT = 10;

const QUESTION_TYPES: readonly QuestionType[] = [
  'short_text',
  'long_text',
  'single_choice',
  'multiple_choice',
  'checkbox',
  'link',
];

const STATUS_TONE: Record<SampleEventStatus, 'info' | 'success' | 'warning' | 'danger'> = {
  draft: 'info',
  pending: 'warning',
  published: 'success',
  returned: 'danger',
  completed: 'success',
};

const T = t50.setup;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function istNowLabel(): string {
  return `${toIstParts(new Date().toISOString()).time} IST`;
}

function resolveHelperLimit(limit: number, canRaiseLimit: boolean): number {
  return canRaiseLimit ? limit : Math.min(limit, DEFAULT_HELPER_LIMIT);
}

function initialEventState(
  copyId: string | undefined,
  draftId: string | undefined,
  canRaiseLimit: boolean
): {
  sourceId: string;
  event: SampleManagedEvent;
} {
  const draftMatch = draftId ? SAMPLE_MANAGED_EVENTS.find((e) => e.id === draftId) : undefined;
  if (draftMatch) {
    return {
      sourceId: '',
      event: {
        ...draftMatch,
        helperLimit: resolveHelperLimit(draftMatch.helperLimit, canRaiseLimit),
        days: draftMatch.days.map((d) => ({ ...d })),
        agenda: draftMatch.agenda.map((a) => ({ ...a })),
        speakers: draftMatch.speakers.map((s) => ({ ...s })),
        questions: draftMatch.questions.map((q) => ({ ...q, options: [...q.options] })),
        team: draftMatch.team.map((m) => ({ ...m })),
      },
    };
  }
  const copyMatch = copyId ? SAMPLE_MANAGED_EVENTS.find((e) => e.id === copyId) : undefined;
  if (copyMatch) {
    return {
      sourceId: copyMatch.id,
      event: {
        ...copyMatch,
        id: `${copyMatch.id}-copy`,
        title: T.draft.copyTitle(copyMatch.title),
        status: 'draft',
        remarks: undefined,
        helperLimit: resolveHelperLimit(copyMatch.helperLimit, canRaiseLimit),
        days: copyMatch.days.map((d) => ({ ...d })),
        agenda: copyMatch.agenda.map((a) => ({ ...a })),
        speakers: copyMatch.speakers.map((s) => ({ ...s })),
        questions: copyMatch.questions.map((q) => ({ ...q, options: [...q.options] })),
        team: copyMatch.team.map((m) => ({ ...m })),
      },
    };
  }
  return {
    sourceId: '',
    event: {
      id: 'new-draft',
      title: '',
      hostType: 'club',
      hostName: SAMPLE_HOSTS.club[0],
      departmentScope: 'CSE Department',
      approverTarget: T.approval.departmentApprover('CSE'),
      venue: '',
      mapLink: '',
      capacity: null,
      guestsAllowed: false,
      status: 'draft',
      days: [{ id: 'd-init', date: addDays(istToday(), 7), startTime: '10:00', endTime: '13:00' }],
      agenda: [],
      speakers: [],
      questions: [],
      team: SAMPLE_TEAM_ROSTER.map((m) => ({ ...m })),
      helperLimit: DEFAULT_HELPER_LIMIT,
      minDaysForCertificate: 1,
      feedbackEnabled: true,
    },
  };
}

type ManageEventSetupProps = {
  initialCopyId?: string;
  initialDraftId?: string;
  isAdmin: boolean;
};

/** Full T50 Event Set-up workspace: Create/Copy Draft, 6 setup tabs, and Approval simulation. */
export function ManageEventSetup({ initialCopyId, initialDraftId, isAdmin }: ManageEventSetupProps) {
  const wide = useWide();
  const theme = useTheme();
  const showWebFirstNotice = !wide || Platform.OS !== 'web';
  const nextIdRef = useRef(1);
  const makeId = (prefix: string) => `${prefix}-${nextIdRef.current++}`;

  const canRaiseLimit = isAdmin;

  const [initial] = useState(() => initialEventState(initialCopyId, initialDraftId, canRaiseLimit));
  const [resetCount, setResetCount] = useState(0);
  const [copySourceId, setCopySourceId] = useState(initial.sourceId);
  const [copiedBanner, setCopiedBanner] = useState(
    initial.sourceId ? SAMPLE_MANAGED_EVENTS.find((e) => e.id === initial.sourceId)?.title ?? '' : ''
  );

  const [title, setTitle] = useState(initial.event.title);
  const [hostType, setHostType] = useState<'club' | 'department'>(initial.event.hostType);
  const [hostName, setHostName] = useState(initial.event.hostName);
  const [baseApproverTarget, setBaseApproverTarget] = useState(initial.event.approverTarget);
  const [venue, setVenue] = useState(initial.event.venue);
  const [mapLink, setMapLink] = useState(initial.event.mapLink);
  const [capacityText, setCapacityText] = useState(initial.event.capacity ? String(initial.event.capacity) : '');
  const [guestsAllowed, setGuestsAllowed] = useState(initial.event.guestsAllowed);
  const [status, setStatus] = useState<SampleEventStatus>(initial.event.status);
  const [returnedComment, setReturnedComment] = useState(initial.event.remarks ?? '');
  const [savedAt, setSavedAt] = useState('');

  const [activeTab, setActiveTab] = useState<SetupTab>('days');
  const [days, setDays] = useState<SampleDayRow[]>(initial.event.days);
  const [agenda, setAgenda] = useState<SampleAgendaItem[]>(initial.event.agenda);
  const [speakers, setSpeakers] = useState<SampleSpeaker[]>(initial.event.speakers);
  const [questions, setQuestions] = useState<SampleQuestion[]>(initial.event.questions);
  const [team, setTeam] = useState<SampleTeamMember[]>(initial.event.team);
  const [helperLimit, setHelperLimit] = useState(initial.event.helperLimit);
  const [minDaysForCert, setMinDaysForCert] = useState(
    Math.min(initial.event.minDaysForCertificate, Math.max(initial.event.days.length, 1))
  );
  const [feedbackEnabled, setFeedbackEnabled] = useState(initial.event.feedbackEnabled);
  const [certRoster, setCertRoster] = useState<SampleCertificateAttendee[]>(() =>
    SAMPLE_CERTIFICATE_ROSTER.map((r) => ({ ...r }))
  );

  const approverTarget =
    hostType === 'department' ? T.approval.departmentApprover(hostName.split(' ')[0]) : baseApproverTarget;

  function applyCopySource(nextSourceId: string) {
    setCopySourceId(nextSourceId);
    setResetCount((c) => c + 1);
    setCertRoster(SAMPLE_CERTIFICATE_ROSTER.map((r) => ({ ...r })));

    if (!nextSourceId) {
      const fresh = initialEventState(undefined, undefined, canRaiseLimit);
      setCopiedBanner('');
      setTitle(fresh.event.title);
      setHostType(fresh.event.hostType);
      setHostName(fresh.event.hostName);
      setBaseApproverTarget(fresh.event.approverTarget);
      setVenue(fresh.event.venue);
      setMapLink(fresh.event.mapLink);
      setCapacityText('');
      setGuestsAllowed(false);
      setStatus('draft');
      setReturnedComment('');
      setDays(fresh.event.days);
      setAgenda([]);
      setSpeakers([]);
      setQuestions([]);
      setTeam(fresh.event.team);
      setHelperLimit(DEFAULT_HELPER_LIMIT);
      setMinDaysForCert(1);
      setFeedbackEnabled(true);
      setSavedAt('');
      return;
    }

    const source = SAMPLE_MANAGED_EVENTS.find((e) => e.id === nextSourceId);
    if (!source) return;
    setCopiedBanner(source.title);
    setTitle(T.draft.copyTitle(source.title));
    setHostType(source.hostType);
    setHostName(source.hostName);
    setBaseApproverTarget(source.approverTarget);
    setVenue(source.venue);
    setMapLink(source.mapLink);
    setCapacityText(source.capacity ? String(source.capacity) : '');
    setGuestsAllowed(source.guestsAllowed);
    setStatus('draft');
    setReturnedComment('');
    setDays(source.days.map((d) => ({ ...d })));
    setAgenda(source.agenda.map((a) => ({ ...a })));
    setSpeakers(source.speakers.map((s) => ({ ...s })));
    setQuestions(source.questions.map((q) => ({ ...q, options: [...q.options] })));
    setTeam(source.team.map((m) => ({ ...m })));
    setHelperLimit(resolveHelperLimit(source.helperLimit, canRaiseLimit));
    setMinDaysForCert(Math.min(source.minDaysForCertificate, Math.max(source.days.length, 1)));
    setFeedbackEnabled(source.feedbackEnabled);
    setSavedAt('');
  }

  const trimmedMapLink = mapLink.trim();
  const mapLinkInvalid = trimmedMapLink.length > 0 && !isValidHttpUrl(trimmedMapLink);
  const trimmedCapacity = capacityText.trim();
  const capacityInvalid = trimmedCapacity.length > 0 && (!/^\d+$/.test(trimmedCapacity) || Number(trimmedCapacity) <= 0);
  const hasInvalidDay = days.some(
    (d) => !d.date.trim() || !d.startTime || !d.endTime || d.endTime <= d.startTime
  );
  const hasDuplicateDates = new Set(days.map((d) => d.date.trim()).filter(Boolean)).size !== days.length;
  const draftValid =
    title.trim().length >= 3 &&
    venue.trim().length >= 2 &&
    days.length > 0 &&
    !hasInvalidDay &&
    !hasDuplicateDates &&
    !mapLinkInvalid &&
    !capacityInvalid;
  const effectiveMinDays = Math.min(minDaysForCert, Math.max(days.length, 1));

  return (
    <View style={styles.root}>
      {showWebFirstNotice ? <Notice tone="warning">{T.webBanner}</Notice> : null}

      <View style={[styles.statusStrip, { backgroundColor: theme.backgroundElement }]}>
        <View style={styles.statusLeft}>
          <ThemedText type="smallBold">{T.statusLabel}</ThemedText>
          <Tag label={t50.manage.draftsAndEvents.statuses[status] ?? status} tone={STATUS_TONE[status]} />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {T.approval.targetScope(approverTarget)}
        </ThemedText>
      </View>

      {status === 'returned' && returnedComment ? (
        <Notice tone="danger">{T.approval.returnedNotice(returnedComment)}</Notice>
      ) : null}

      <View style={wide ? styles.wideGrid : styles.column}>
        <View style={wide ? styles.leftCol : styles.column}>
          <SetupDraftSection
            copySourceId={copySourceId}
            copiedBanner={copiedBanner}
            onSelectCopy={applyCopySource}
            hostType={hostType}
            onChangeHostType={(next) => {
              setHostType(next);
              const nextHost = SAMPLE_HOSTS[next][0];
              setHostName(nextHost);
              if (next === 'club') setBaseApproverTarget(T.approval.departmentApprover('CSE'));
            }}
            hostName={hostName}
            onChangeHostName={setHostName}
            title={title}
            onChangeTitle={setTitle}
            venue={venue}
            onChangeVenue={setVenue}
            mapLink={mapLink}
            onChangeMapLink={setMapLink}
            capacityText={capacityText}
            onChangeCapacityText={setCapacityText}
            capacityInvalid={capacityInvalid}
            mapLinkInvalid={mapLinkInvalid}
            guestsAllowed={guestsAllowed}
            onChangeGuestsAllowed={setGuestsAllowed}
            draftValid={draftValid}
            savedAt={savedAt}
            onSaveDraft={() => {
              if (!draftValid) return;
              if (status === 'returned') setStatus('draft');
              setSavedAt(istNowLabel());
            }}
          />

          <SetupApprovalSection
            key={`approval-${resetCount}`}
            approverTarget={approverTarget}
            status={status}
            draftValid={draftValid}
            returnedComment={returnedComment}
            onSendForApproval={() => {
              setStatus('pending');
              setReturnedComment('');
            }}
            onApprove={() => {
              setStatus('published');
              setReturnedComment('');
            }}
            onReturn={(comment) => {
              setStatus('returned');
              setReturnedComment(comment);
            }}
          />
        </View>

        <View style={wide ? styles.rightCol : styles.column}>
          <SectionTitle>{T.steps.step2}</SectionTitle>
          <ChipGroup
            label={T.steps.step2}
            hideLabel
            options={T.tabs}
            value={activeTab}
            onChange={setActiveTab}
          />

          {activeTab === 'days' ? (
            <DaysTab
              key={`days-${resetCount}`}
              days={days}
              hasDuplicateDates={hasDuplicateDates}
              onAdd={() => {
                const lastDate = days[days.length - 1]?.date ?? istToday();
                setDays((prev) => [
                  ...prev,
                  { id: makeId('day'), date: addDays(lastDate, 1), startTime: '10:00', endTime: '16:00' },
                ]);
              }}
              onUpdate={(id, patch) =>
                setDays((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)))
              }
              onRemove={(id) => {
                if (days.length <= 1) return;
                const nextLength = days.length - 1;
                setDays((prev) => prev.filter((row) => row.id !== id));
                setAgenda((prev) => prev.filter((item) => item.dayNumber <= nextLength));
                setMinDaysForCert((current) => Math.min(current, nextLength));
              }}
            />
          ) : null}

          {activeTab === 'agenda' ? (
            <AgendaTab
              key={`agenda-${resetCount}`}
              dayCount={days.length}
              agenda={agenda}
              makeId={makeId}
              onAdd={(item) => setAgenda((prev) => [...prev, item])}
              onRemove={(id) => setAgenda((prev) => prev.filter((item) => item.id !== id))}
            />
          ) : null}

          {activeTab === 'speakers' ? (
            <SpeakersTab
              key={`speakers-${resetCount}`}
              speakers={speakers}
              makeId={makeId}
              onAdd={(speaker) => setSpeakers((prev) => [...prev, speaker])}
              onRemove={(id) => setSpeakers((prev) => prev.filter((s) => s.id !== id))}
            />
          ) : null}

          {activeTab === 'questions' ? (
            <QuestionsTab
              key={`questions-${resetCount}`}
              questions={questions}
              makeId={makeId}
              onAdd={(question) => setQuestions((prev) => [...prev, question])}
              onRemove={(id) => setQuestions((prev) => prev.filter((q) => q.id !== id))}
            />
          ) : null}

          {activeTab === 'team' ? (
            <TeamTab
              key={`team-${resetCount}`}
              team={team}
              helperLimit={helperLimit}
              canRaiseLimit={canRaiseLimit}
              makeId={makeId}
              onRaiseLimit={() => {
                if (!canRaiseLimit) return;
                setHelperLimit((n) => n + 5);
              }}
              onChangeRole={(id, nextRole) => {
                setTeam((prev) => {
                  const target = prev.find((m) => m.id === id);
                  if (!target) return prev;
                  const currentHelpers = prev.filter((m) => m.role !== 'Team lead').length;
                  if (target.role === 'Team lead' && nextRole !== 'Team lead' && currentHelpers >= helperLimit) {
                    return prev;
                  }
                  return prev.map((m) => (m.id === id ? { ...m, role: nextRole } : m));
                });
              }}
              onAdd={(member) => setTeam((prev) => [...prev, member])}
              onRemove={(id) => {
                setTeam((prev) => (prev.length <= 1 ? prev : prev.filter((m) => m.id !== id)));
              }}
            />
          ) : null}

          {activeTab === 'certificates' ? (
            <CertificatesTab
              key={`certs-${resetCount}`}
              totalDays={Math.max(days.length, 1)}
              minDays={effectiveMinDays}
              onChangeMinDays={setMinDaysForCert}
              feedbackEnabled={feedbackEnabled}
              onToggleFeedback={setFeedbackEnabled}
              roster={certRoster}
              onUpdateRoster={(id, override, reason) =>
                setCertRoster((prev) =>
                  prev.map((row) =>
                    row.id === id
                      ? {
                          ...row,
                          override,
                          overrideReason: override === 'auto' ? '' : reason,
                          overrideAt: override === 'auto' ? '' : istNowLabel(),
                        }
                      : row
                  )
                )
              }
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

type SetupDraftSectionProps = {
  copySourceId: string;
  copiedBanner: string;
  onSelectCopy: (id: string) => void;
  hostType: 'club' | 'department';
  onChangeHostType: (type: 'club' | 'department') => void;
  hostName: string;
  onChangeHostName: (name: string) => void;
  title: string;
  onChangeTitle: (v: string) => void;
  venue: string;
  onChangeVenue: (v: string) => void;
  mapLink: string;
  onChangeMapLink: (v: string) => void;
  capacityText: string;
  onChangeCapacityText: (v: string) => void;
  capacityInvalid: boolean;
  mapLinkInvalid: boolean;
  guestsAllowed: boolean;
  onChangeGuestsAllowed: (v: boolean) => void;
  draftValid: boolean;
  savedAt: string;
  onSaveDraft: () => void;
};

function SetupDraftSection(props: SetupDraftSectionProps) {
  const copyOptions = [
    { value: '', label: T.draft.startFresh },
    ...SAMPLE_MANAGED_EVENTS.map((e) => ({ value: e.id, label: e.title })),
  ];
  const hostOptions = SAMPLE_HOSTS[props.hostType].map((h) => ({ value: h, label: h }));

  return (
    <Card>
      <SectionTitle>{T.steps.step1}</SectionTitle>
      <ChipGroup
        label={T.draft.copyPickerLabel}
        options={copyOptions}
        value={props.copySourceId}
        onChange={props.onSelectCopy}
      />
      {props.copiedBanner ? <Notice tone="success">{T.draft.copiedNotice(props.copiedBanner)}</Notice> : null}

      <ChipGroup
        label={T.draft.hostTypeLabel}
        options={[
          { value: 'club', label: T.draft.hostClub },
          { value: 'department', label: T.draft.hostDepartment },
        ]}
        value={props.hostType}
        onChange={props.onChangeHostType}
      />
      <ChipGroup
        label={T.draft.hostPickerLabel}
        options={hostOptions}
        value={props.hostName}
        onChange={props.onChangeHostName}
      />

      <View style={styles.badgePreviewRow}>
        <Badge badge={badgeFor(props.title)} size={88} ghost={!props.title.trim()} onWhite />
        <View style={styles.flex}>
          <ThemedText type="smallBold">{T.draft.badgePreviewTitle}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {T.draft.badgePreviewHint}
          </ThemedText>
        </View>
      </View>

      <TextField
        label={T.draft.titleLabel}
        placeholder={T.draft.titlePlaceholder}
        value={props.title}
        onChangeText={props.onChangeTitle}
        maxLength={120}
      />
      <TextField
        label={T.draft.venueLabel}
        placeholder={T.draft.venuePlaceholder}
        value={props.venue}
        onChangeText={props.onChangeVenue}
        icon="pin"
        maxLength={200}
      />
      <TextField
        label={T.draft.mapLinkLabel}
        placeholder={T.draft.mapLinkPlaceholder}
        hint={props.mapLinkInvalid ? T.draft.invalidMapLink : undefined}
        value={props.mapLink}
        onChangeText={props.onChangeMapLink}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <TextField
        label={T.draft.capacityLabel}
        placeholder={T.draft.capacityPlaceholder}
        hint={props.capacityInvalid ? T.draft.invalidCapacity : undefined}
        value={props.capacityText}
        onChangeText={props.onChangeCapacityText}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={5}
      />
      <Checkbox
        label={T.draft.guestsAllowed}
        checked={props.guestsAllowed}
        onChange={props.onChangeGuestsAllowed}
      />

      <Notice>{T.draft.visibilityNotice}</Notice>
      {!props.draftValid ? (
        <ThemedText type="small" themeColor="textSecondary">
          {T.draft.validationHint}
        </ThemedText>
      ) : null}
      {props.savedAt ? <Notice tone="success">{T.draft.savedSuccess(props.savedAt)}</Notice> : null}
      <Button label={T.draft.saveDraft} disabled={!props.draftValid} onPress={props.onSaveDraft} />
    </Card>
  );
}

function DaysTab({
  days,
  hasDuplicateDates,
  onAdd,
  onUpdate,
  onRemove,
}: {
  days: SampleDayRow[];
  hasDuplicateDates: boolean;
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<SampleDayRow>) => void;
  onRemove: (id: string) => void;
}) {
  const theme = useTheme();
  return (
    <Card>
      <ThemedText type="heading">{T.days.heading}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {T.days.hint}
      </ThemedText>
      {days.length === 0 ? <Notice>{T.days.empty}</Notice> : null}
      {hasDuplicateDates ? <Notice tone="danger">{T.days.duplicateDate}</Notice> : null}
      {days.map((day, index) => {
        const dayLabel = T.days.dayTitle(index);
        const invalidRange = !!day.startTime && !!day.endTime && day.endTime <= day.startTime;
        return (
          <View key={day.id} style={[styles.subCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <ThemedText type="smallBold">{dayLabel}</ThemedText>
              {days.length > 1 ? (
                <Button
                  label={T.days.removeDay}
                  accessibilityLabel={T.days.removeDayFor(dayLabel)}
                  variant="danger"
                  onPress={() => onRemove(day.id)}
                />
              ) : null}
            </View>
            <DateField
              label={T.days.dateLabel}
              value={day.date}
              onChange={(date) => onUpdate(day.id, { date })}
            />
            <View style={styles.rowWrap}>
              <View style={styles.flexMin}>
                <TimeField
                  label={T.days.startLabel}
                  value={day.startTime}
                  onChange={(startTime) => onUpdate(day.id, { startTime })}
                />
              </View>
              <View style={styles.flexMin}>
                <TimeField
                  label={T.days.endLabel}
                  value={day.endTime}
                  onChange={(endTime) => onUpdate(day.id, { endTime })}
                />
              </View>
            </View>
            {invalidRange ? <Notice tone="danger">{T.days.invalidRange}</Notice> : null}
          </View>
        );
      })}
      <Button label={T.days.addDay} icon="plus" variant="secondary" onPress={onAdd} />
    </Card>
  );
}

function AgendaTab({
  dayCount,
  agenda,
  makeId,
  onAdd,
  onRemove,
}: {
  dayCount: number;
  agenda: SampleAgendaItem[];
  makeId: (prefix: string) => string;
  onAdd: (item: SampleAgendaItem) => void;
  onRemove: (id: string) => void;
}) {
  const theme = useTheme();
  const [dayNumber, setDayNumber] = useState(1);
  const [timeSlot, setTimeSlot] = useState('');
  const [title, setTitle] = useState('');
  const [room, setRoom] = useState('');

  const safeDayCount = Math.max(dayCount, 1);
  const selectedDay = Math.min(dayNumber, safeDayCount);
  const dayOptions = Array.from({ length: safeDayCount }, (_, i) => ({
    value: i + 1,
    label: T.days.dayTitle(i),
  }));

  return (
    <Card>
      <ThemedText type="heading">{T.agenda.heading}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {T.agenda.hint}
      </ThemedText>
      {agenda.length === 0 ? <Notice>{T.agenda.empty}</Notice> : null}
      {agenda.map((item) => (
        <View key={item.id} style={[styles.subCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <Tag label={T.days.dayTitle(item.dayNumber - 1)} />
            <Button
              label={T.agenda.removeItem}
              accessibilityLabel={T.agenda.removeItemFor(item.title)}
              variant="plain"
              onPress={() => onRemove(item.id)}
            />
          </View>
          <ThemedText type="smallBold">{item.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[item.timeSlot, item.room].filter(Boolean).join(' · ')}
          </ThemedText>
        </View>
      ))}
      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <ChipGroup label={T.agenda.daySelectLabel} options={dayOptions} value={selectedDay} onChange={setDayNumber} />
      <TextField
        label={T.agenda.timeSlotLabel}
        placeholder={T.agenda.timeSlotPlaceholder}
        value={timeSlot}
        onChangeText={setTimeSlot}
      />
      <TextField
        label={T.agenda.sessionTitleLabel}
        placeholder={T.agenda.sessionTitlePlaceholder}
        value={title}
        onChangeText={setTitle}
      />
      <TextField
        label={T.agenda.roomLabel}
        placeholder={T.agenda.roomPlaceholder}
        value={room}
        onChangeText={setRoom}
      />
      <Button
        label={T.agenda.addItem}
        icon="plus"
        variant="secondary"
        disabled={!title.trim() || !timeSlot.trim()}
        onPress={() => {
          onAdd({
            id: makeId('ag'),
            dayNumber: selectedDay,
            timeSlot: timeSlot.trim(),
            title: title.trim(),
            room: room.trim(),
          });
          setTimeSlot('');
          setTitle('');
          setRoom('');
        }}
      />
    </Card>
  );
}

function SpeakersTab({
  speakers,
  makeId,
  onAdd,
  onRemove,
}: {
  speakers: SampleSpeaker[];
  makeId: (prefix: string) => string;
  onAdd: (speaker: SampleSpeaker) => void;
  onRemove: (id: string) => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [topic, setTopic] = useState('');

  return (
    <Card>
      <ThemedText type="heading">{T.speakers.heading}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {T.speakers.hint}
      </ThemedText>
      {speakers.length === 0 ? <Notice>{T.speakers.empty}</Notice> : null}
      {speakers.map((s) => (
        <View key={s.id} style={[styles.subCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <ThemedText type="smallBold">{s.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {s.designation}
              </ThemedText>
            </View>
            <Button
              label={T.speakers.removeSpeaker}
              accessibilityLabel={T.speakers.removeSpeakerFor(s.name)}
              variant="plain"
              onPress={() => onRemove(s.id)}
            />
          </View>
          {s.topic ? <ThemedText type="small">{s.topic}</ThemedText> : null}
        </View>
      ))}
      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <TextField label={T.speakers.nameLabel} placeholder={T.speakers.namePlaceholder} value={name} onChangeText={setName} />
      <TextField
        label={T.speakers.designationLabel}
        placeholder={T.speakers.designationPlaceholder}
        value={designation}
        onChangeText={setDesignation}
      />
      <TextField
        label={T.speakers.topicLabel}
        placeholder={T.speakers.topicPlaceholder}
        value={topic}
        onChangeText={setTopic}
      />
      <Button
        label={T.speakers.addSpeaker}
        icon="plus"
        variant="secondary"
        disabled={!name.trim() || !designation.trim()}
        onPress={() => {
          onAdd({
            id: makeId('sp'),
            name: name.trim(),
            designation: designation.trim(),
            topic: topic.trim(),
          });
          setName('');
          setDesignation('');
          setTopic('');
        }}
      />
    </Card>
  );
}

function QuestionsTab({
  questions,
  makeId,
  onAdd,
  onRemove,
}: {
  questions: SampleQuestion[];
  makeId: (prefix: string) => string;
  onAdd: (question: SampleQuestion) => void;
  onRemove: (id: string) => void;
}) {
  const theme = useTheme();
  const [prompt, setPrompt] = useState('');
  const [type, setType] = useState<QuestionType>('short_text');
  const [required, setRequired] = useState(true);
  const [optionsText, setOptionsText] = useState('');

  const needsOptions = type === 'single_choice' || type === 'multiple_choice';
  const parsedOptions = optionsText
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const canAdd = prompt.trim().length >= 3 && (!needsOptions || parsedOptions.length >= 2);

  return (
    <Card>
      <ThemedText type="heading">{T.questions.heading}</ThemedText>
      <Notice tone="warning">{T.questions.lateNotice}</Notice>
      {questions.length === 0 ? <Notice>{T.questions.empty}</Notice> : null}
      {questions.map((q) => (
        <View key={q.id} style={[styles.subCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <View style={styles.tagRow}>
              <Tag label={T.questions.typeLabels[q.type] ?? q.type} />
              <Tag label={q.required ? T.questions.requiredTag : T.questions.optionalTag} tone={q.required ? 'warning' : 'info'} />
            </View>
            <Button
              label={T.questions.removeQuestion}
              accessibilityLabel={T.questions.removeQuestionFor(q.prompt)}
              variant="plain"
              onPress={() => onRemove(q.id)}
            />
          </View>
          <ThemedText type="smallBold">{q.prompt}</ThemedText>
          {q.options.length > 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              {q.options.join(' · ')}
            </ThemedText>
          ) : null}
        </View>
      ))}
      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <TextField
        label={T.questions.promptLabel}
        placeholder={T.questions.promptPlaceholder}
        value={prompt}
        onChangeText={setPrompt}
      />
      <ChipGroup
        label={T.questions.typeLabel}
        options={QUESTION_TYPES.map((value) => ({ value, label: T.questions.typeLabels[value] }))}
        value={type}
        onChange={setType}
      />
      {needsOptions ? (
        <TextField
          label={T.questions.optionsLabel}
          placeholder={T.questions.optionsPlaceholder}
          value={optionsText}
          onChangeText={setOptionsText}
        />
      ) : null}
      <Checkbox label={T.questions.requiredToggle} checked={required} onChange={setRequired} />
      {!canAdd ? (
        <ThemedText type="small" themeColor="textSecondary">
          {needsOptions ? T.questions.optionsHint : T.questions.promptHint}
        </ThemedText>
      ) : null}
      <Button
        label={T.questions.addQuestion}
        icon="plus"
        variant="secondary"
        disabled={!canAdd}
        onPress={() => {
          onAdd({
            id: makeId('q'),
            prompt: prompt.trim(),
            type,
            required,
            options: needsOptions ? parsedOptions : [],
          });
          setPrompt('');
          setOptionsText('');
        }}
      />
    </Card>
  );
}

function TeamTab({
  team,
  helperLimit,
  canRaiseLimit,
  makeId,
  onRaiseLimit,
  onChangeRole,
  onAdd,
  onRemove,
}: {
  team: SampleTeamMember[];
  helperLimit: number;
  canRaiseLimit: boolean;
  makeId: (prefix: string) => string;
  onRaiseLimit: () => void;
  onChangeRole: (id: string, role: SampleTeamRole) => void;
  onAdd: (member: SampleTeamMember) => void;
  onRemove: (id: string) => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [role, setRole] = useState<SampleTeamRole>('Coordinator');

  // Spec §3: only Coordinators and Volunteers count against the helper limit; Team lead does not.
  const helperCount = team.filter((m) => m.role !== 'Team lead').length;
  const helpersFull = helperCount >= helperLimit;
  const normalizedStudentId = studentId.trim().toLowerCase();
  const duplicateMember =
    normalizedStudentId.length > 0 && team.some((m) => m.studentId.trim().toLowerCase() === normalizedStudentId);
  const addBlockedByLimit = role !== 'Team lead' && helpersFull;

  return (
    <Card>
      <ThemedText type="heading">{T.team.heading}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {T.team.roleSummary}
      </ThemedText>

      <View style={[styles.limitBox, { backgroundColor: theme.card }]}>
        <View style={styles.rowBetween}>
          <ThemedText type="smallBold">{T.team.helperCount(helperCount, helperLimit)}</ThemedText>
          <Button label={T.team.raiseLimit} variant="secondary" disabled={!canRaiseLimit} onPress={onRaiseLimit} />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {canRaiseLimit ? T.team.limitRaised(helperLimit) : T.team.limitLocked}
        </ThemedText>
      </View>

      {helpersFull ? <Notice tone="warning">{T.team.limitReachedNotice}</Notice> : null}
      {team.length <= 1 ? <Notice>{T.team.minTeamNotice}</Notice> : null}

      {team.map((member) => (
        <View key={member.id} style={[styles.subCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <ThemedText type="smallBold">{member.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {member.studentId} · {T.team.roleHints[member.role]}
              </ThemedText>
            </View>
            {team.length > 1 ? (
              <Button
                label={T.team.removeMember}
                accessibilityLabel={T.team.removeMemberFor(member.name)}
                variant="plain"
                onPress={() => onRemove(member.id)}
              />
            ) : null}
          </View>
          <View style={styles.tagRow}>
            <Tag label={member.role} />
            <Tag
              label={member.phoneConsentAccepted ? T.team.phoneConsentOk : T.team.phoneConsentPending}
              tone={member.phoneConsentAccepted ? 'success' : 'warning'}
            />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {member.phoneConsentAccepted ? member.phoneDisplay : T.team.phoneHidden}
          </ThemedText>
          <ChipGroup
            label={T.team.addRoleLabel}
            hideLabel
            options={T.team.roles}
            value={member.role}
            onChange={(nextRole) => onChangeRole(member.id, nextRole)}
          />
        </View>
      ))}

      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <TextField label={T.team.addNameLabel} placeholder={T.team.addNamePlaceholder} value={name} onChangeText={setName} />
      <TextField
        label={T.team.addIdLabel}
        placeholder={T.team.addIdPlaceholder}
        hint={duplicateMember ? T.team.duplicateMember : undefined}
        value={studentId}
        onChangeText={setStudentId}
      />
      <ChipGroup label={T.team.addRoleLabel} options={T.team.roles} value={role} onChange={setRole} />
      <Notice>{T.team.pendingConsentNote}</Notice>
      <Button
        label={T.team.addMember}
        icon="plus"
        variant="secondary"
        disabled={addBlockedByLimit || duplicateMember || !name.trim() || !studentId.trim()}
        onPress={() => {
          onAdd({
            id: makeId('tm'),
            name: name.trim(),
            studentId: studentId.trim(),
            role,
            phoneConsentAccepted: false,
            phoneDisplay: T.team.phoneHidden,
          });
          setName('');
          setStudentId('');
        }}
      />
    </Card>
  );
}

function CertificatesTab({
  totalDays,
  minDays,
  onChangeMinDays,
  feedbackEnabled,
  onToggleFeedback,
  roster,
  onUpdateRoster,
}: {
  totalDays: number;
  minDays: number;
  onChangeMinDays: (n: number) => void;
  feedbackEnabled: boolean;
  onToggleFeedback: (v: boolean) => void;
  roster: SampleCertificateAttendee[];
  onUpdateRoster: (id: string, override: CertificateOverride, reason: string) => void;
}) {
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const theme = useTheme();

  const dayOptions = Array.from({ length: totalDays }, (_, i) => ({
    value: i + 1,
    label: T.certificates.dayOptionLabel(i + 1, totalDays),
  }));

  return (
    <Card>
      <ThemedText type="heading">{T.certificates.heading}</ThemedText>
      <ChipGroup
        label={T.certificates.minDaysLabel(totalDays)}
        options={dayOptions}
        value={minDays}
        onChange={onChangeMinDays}
      />
      <Notice>{T.certificates.ruleSummary(minDays, totalDays)}</Notice>

      <Checkbox
        label={T.certificates.feedbackToggle}
        checked={feedbackEnabled}
        onChange={onToggleFeedback}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {feedbackEnabled ? T.certificates.feedbackHintOn : T.certificates.feedbackHintOff}
      </ThemedText>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <ThemedText type="heading">{T.certificates.rosterHeading}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {T.certificates.rosterHint}
      </ThemedText>

      {roster.map((row) => {
        const autoQualifies = row.daysAttended >= minDays;
        const qualifies = row.override === 'give' ? true : row.override === 'withhold' ? false : autoQualifies;
        const draftReason = reasonDrafts[row.id] ?? '';
        const reasonOk = draftReason.trim().length >= 3;

        return (
          <View key={row.id} style={[styles.subCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <ThemedText type="smallBold">{row.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {row.studentId} · {row.branch}
                </ThemedText>
              </View>
              <Tag label={qualifies ? T.certificates.qualifies : T.certificates.doesNotQualify} tone={qualifies ? 'success' : 'danger'} />
            </View>

            <View style={styles.tagRow}>
              <Tag label={T.certificates.attendedSummary(row.daysAttended, totalDays)} />
              {row.override === 'give' ? <Tag label={T.certificates.overrideGive} tone="success" /> : null}
              {row.override === 'withhold' ? <Tag label={T.certificates.overrideWithhold} tone="warning" /> : null}
            </View>

            {row.overrideReason ? (
              <ThemedText type="small" themeColor="textSecondary">
                {T.certificates.loggedReason(row.overrideReason, row.overrideAt)}
              </ThemedText>
            ) : null}

            <TextField
              label={T.certificates.reasonLabel}
              placeholder={T.certificates.reasonPlaceholder}
              value={draftReason}
              onChangeText={(text) => setReasonDrafts((prev) => ({ ...prev, [row.id]: text }))}
            />
            <View style={styles.rowWrap}>
              <Button
                label={T.certificates.giveAction}
                accessibilityLabel={T.certificates.giveFor(row.name)}
                variant="secondary"
                disabled={!reasonOk}
                style={styles.flexMin}
                onPress={() => {
                  onUpdateRoster(row.id, 'give', draftReason.trim());
                  setReasonDrafts((prev) => ({ ...prev, [row.id]: '' }));
                }}
              />
              <Button
                label={T.certificates.withholdAction}
                accessibilityLabel={T.certificates.withholdFor(row.name)}
                variant="danger"
                disabled={!reasonOk}
                style={styles.flexMin}
                onPress={() => {
                  onUpdateRoster(row.id, 'withhold', draftReason.trim());
                  setReasonDrafts((prev) => ({ ...prev, [row.id]: '' }));
                }}
              />
              {row.override !== 'auto' ? (
                <Button
                  label={T.certificates.resetAction}
                  accessibilityLabel={T.certificates.resetFor(row.name)}
                  variant="plain"
                  onPress={() => onUpdateRoster(row.id, 'auto', '')}
                />
              ) : null}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

function SetupApprovalSection({
  approverTarget,
  status,
  draftValid,
  returnedComment,
  onSendForApproval,
  onApprove,
  onReturn,
}: {
  approverTarget: string;
  status: SampleEventStatus;
  draftValid: boolean;
  returnedComment: string;
  onSendForApproval: () => void;
  onApprove: () => void;
  onReturn: (comment: string) => void;
}) {
  const [reviewComment, setReviewComment] = useState('');
  const theme = useTheme();
  const canReview = draftValid && status === 'pending';

  return (
    <Card>
      <SectionTitle>{T.steps.step3}</SectionTitle>
      <View style={styles.scopeRow}>
        <Icon name="shield" size={20} />
        <ThemedText type="smallBold">{T.approval.targetScope(approverTarget)}</ThemedText>
      </View>

      {status === 'pending' ? <Notice tone="warning">{T.approval.sentNotice(approverTarget)}</Notice> : null}
      {status === 'published' ? <Notice tone="success">{T.approval.publishedNotice}</Notice> : null}
      {status === 'returned' && returnedComment ? (
        <Notice tone="danger">{T.approval.returnedNotice(returnedComment)}</Notice>
      ) : null}

      <Button
        label={T.approval.sendForApproval}
        disabled={!draftValid || status === 'pending' || status === 'published'}
        onPress={onSendForApproval}
      />

      <View style={[styles.subCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <ThemedText type="smallBold">{T.approval.simulationTitle}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {T.approval.simulationHint}
        </ThemedText>
        {status !== 'pending' && status !== 'published' ? (
          <ThemedText type="small" themeColor="textSecondary">
            {T.approval.submitFirstHint}
          </ThemedText>
        ) : null}
        <TextField
          label={T.approval.reviewCommentLabel}
          placeholder={T.approval.reviewCommentPlaceholder}
          value={reviewComment}
          onChangeText={setReviewComment}
        />
        <View style={styles.rowWrap}>
          <Button
            label={T.approval.approveButton}
            style={styles.flexMin}
            disabled={!canReview}
            onPress={() => {
              onApprove();
              setReviewComment('');
            }}
          />
          <Button
            label={T.approval.returnButton}
            variant="danger"
            style={styles.flexMin}
            disabled={!canReview || !reviewComment.trim()}
            onPress={() => {
              onReturn(reviewComment.trim());
              setReviewComment('');
            }}
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { gap: Spacing.three },
  column: { gap: Spacing.three },
  wideGrid: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.four },
  leftCol: { flex: 1, minWidth: 320, gap: Spacing.three },
  rightCol: { flex: 1.35, minWidth: 360, gap: Spacing.three },
  statusStrip: {
    borderRadius: Radius.control,
    padding: Spacing.three,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  statusLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  badgePreviewRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1, gap: 2 },
  flexMin: { flex: 1, minWidth: 140 },
  subCard: {
    padding: Spacing.three,
    borderRadius: Radius.control,
    borderWidth: 1,
    gap: Spacing.two,
  },
  limitBox: {
    padding: Spacing.three,
    borderRadius: Radius.control,
    gap: Spacing.one,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  scopeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  divider: { height: 1, opacity: 0.2 },
});
