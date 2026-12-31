import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { ChipGroup } from '@/components/chip-group';
import {
  SAMPLES_ENABLED,
  SAMPLE_REVIEW_EVENTS,
  type SampleReviewEvent,
} from '@/components/sample-t50-admin-data';
import { Card, Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { VerifiedBadge } from '@/components/verified-badge';
import { MaxContentWidth, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useReviewEvent } from '@/lib/api/events';
import type { ReviewEvent } from '@/lib/api/platform.types';
import { useClubs, useDecide, usePortalAccess } from '@/lib/api/portal';
import { useMyProfile } from '@/lib/api/profile';
import { useCanReviewEvent, useEventTeam, useMyRoles } from '@/lib/api/roles';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';
import { t50Admin } from '@/lib/strings/t50-admin';

type TeamMemberRow = {
  user_id: string;
  full_name: string | null;
  id_ending: string | null;
  role: string;
  is_team_lead: boolean;
};

const t = t50Admin.review;
const w = t50Admin.webFirst;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

type DecisionState =
  | { kind: 'approved'; title: string; overrideReason?: string }
  | { kind: 'returned'; title: string; comment: string }
  | null;

const STATUS_TONE: Record<string, 'info' | 'success' | 'warning' | 'danger'> = {
  published: 'success',
  pending: 'warning',
  rejected: 'danger',
  cancelled: 'danger',
};

function KeyValue({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.kvRow}>
      <ThemedText type="smallBold" style={styles.kvLabel}>
        {label}
      </ThemedText>
      <ThemedText type="small" style={styles.flex}>
        {value}
      </ThemedText>
    </View>
  );
}

type DecisionPanelProps = {
  isSample: boolean;
  isOwnRequest: boolean;
  canUseEmergencyOverride: boolean;
  isPendingStatus: boolean;
  approveReady: boolean;
  statusLabel: string;
  simulateOwn: boolean | null;
  onSimulateOwnChange?: (next: boolean) => void;
  emergencyOverride: boolean;
  onEmergencyOverrideChange: (next: boolean) => void;
  overrideReason: string;
  onOverrideReasonChange: (next: string) => void;
  remarks: string;
  onRemarksChange: (next: string) => void;
  selfBlocked: boolean;
  decision: DecisionState;
  onResetDecision: () => void;
  onApprove: () => void;
  onReturn: () => void;
  decideError: unknown;
  approving: boolean;
  returning: boolean;
};

function DecisionPanel({
  isSample,
  isOwnRequest,
  canUseEmergencyOverride,
  isPendingStatus,
  approveReady,
  statusLabel,
  onSimulateOwnChange,
  emergencyOverride,
  onEmergencyOverrideChange,
  overrideReason,
  onOverrideReasonChange,
  remarks,
  onRemarksChange,
  selfBlocked,
  decision,
  onResetDecision,
  onApprove,
  onReturn,
  decideError,
  approving,
  returning,
}: DecisionPanelProps) {
  return (
    <>
      <SectionTitle>{t.sections.decision}</SectionTitle>
      <Card>
        {isSample && onSimulateOwnChange ? (
          <Checkbox
            label={t.simulateOwnRequest}
            checked={isOwnRequest}
            onChange={onSimulateOwnChange}
          />
        ) : null}

        {!isPendingStatus ? <Notice tone="warning">{t.notPendingNotice(statusLabel)}</Notice> : null}

        {isOwnRequest ? (
          <View style={styles.overrideBox}>
            <Notice tone="danger">{t.ownRequestBlock}</Notice>
            {canUseEmergencyOverride ? (
              <>
                <Checkbox
                  label={t.emergencyOverrideLabel}
                  checked={emergencyOverride}
                  onChange={onEmergencyOverrideChange}
                />
                <ThemedText type="small" themeColor="textSecondary">
                  {t.emergencyOverrideHint}
                </ThemedText>
                {emergencyOverride ? (
                  <TextField
                    label={t.overrideReasonLabel}
                    hint={t.overrideReasonHint}
                    value={overrideReason}
                    onChangeText={onOverrideReasonChange}
                  />
                ) : null}
              </>
            ) : null}
          </View>
        ) : null}

        <TextField
          label={t.remarksLabel}
          hint={t.remarksHint}
          value={remarks}
          onChangeText={onRemarksChange}
          multiline
        />

        {decideError ? <Notice tone="danger">{errorMessage(decideError)}</Notice> : null}

        {decision ? (
          <>
            <Notice tone={decision.kind === 'approved' ? 'success' : 'warning'}>
              {decision.kind === 'approved'
                ? t.approvedNotice(decision.title, decision.overrideReason)
                : t.returnedNotice(decision.title, decision.comment)}
            </Notice>
            <Button label={t.resetDecision} variant="secondary" onPress={onResetDecision} />
          </>
        ) : (
          <View style={styles.actions}>
            <Button
              label={t.approve}
              style={styles.flexBtn}
              disabled={!approveReady || !isPendingStatus || selfBlocked}
              loading={approving}
              onPress={onApprove}
            />
            <Button
              label={t.returnWithComment}
              variant="danger"
              style={styles.flexBtn}
              disabled={!isPendingStatus || !remarks.trim()}
              loading={returning}
              onPress={onReturn}
            />
          </View>
        )}
      </Card>
    </>
  );
}

function LiveEventDossier({
  liveData,
  team,
  wide,
  decisionPanel,
}: {
  liveData: ReviewEvent;
  team: TeamMemberRow[] | undefined;
  wide: boolean;
  decisionPanel: React.ReactNode;
}) {
  const theme = useTheme();
  const statusKey = liveData.status ?? '';
  const statusLabel = strings.portal.status[statusKey] ?? statusKey;
  const title = liveData.title ?? '';

  return (
    <>
      <Card>
        <View style={styles.headerRow}>
          <Badge badge={badgeFor(title)} size={64} onWhite />
          <View style={styles.flex}>
            <View style={styles.tags}>
              {statusLabel ? <Tag label={statusLabel} tone={STATUS_TONE[statusKey]} /> : null}
              {liveData.is_verified ? <VerifiedBadge /> : null}
            </View>
            <ThemedText type="title">{title}</ThemedText>
            {liveData.organizer_name ? (
              <ThemedText type="small" themeColor="textSecondary">
                {strings.portal.from(liveData.organizer_name)}
              </ThemedText>
            ) : null}
          </View>
        </View>
      </Card>

      <View style={wide ? styles.twoCol : styles.stack}>
        <View style={wide ? styles.colMain : styles.stack}>
          <SectionTitle>{t.sections.schedule}</SectionTitle>
          <Card>
            {liveData.days?.length ? (
              liveData.days.map((d) => (
                <View key={d.id} style={[styles.rowBlock, { borderColor: theme.border }]}>
                  <ThemedText type="smallBold">
                    {t50Admin.registrations.dayLabel(d.day_no)} · {formatEventDate(d.starts_at)} ·{' '}
                    {strings.events.istTime(formatEventTimeRange(d.starts_at, d.ends_at))}
                  </ThemedText>
                  {d.label ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {d.label}
                    </ThemedText>
                  ) : null}
                </View>
              ))
            ) : liveData.starts_at && liveData.ends_at ? (
              <ThemedText type="smallBold">
                {formatEventDate(liveData.starts_at)} ·{' '}
                {strings.events.istTime(formatEventTimeRange(liveData.starts_at, liveData.ends_at))}
              </ThemedText>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {t.daysEmpty}
              </ThemedText>
            )}
          </Card>

          <SectionTitle>{t.sections.venue}</SectionTitle>
          <Card>
            <ThemedText type="heading">{liveData.venue ?? ''}</ThemedText>
          </Card>

          {liveData.description ? (
            <>
              <SectionTitle>{t.sections.about}</SectionTitle>
              <Card>
                <ThemedText>{liveData.description}</ThemedText>
              </Card>
            </>
          ) : null}

          <SectionTitle>{t.sections.questions}</SectionTitle>
          <Card>
            {liveData.questions?.length ? (
              liveData.questions.map((q) => (
                <View key={q.id} style={[styles.rowBlock, { borderColor: theme.border }]}>
                  <ThemedText type="smallBold">{q.label}</ThemedText>
                  {q.help ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {q.help}
                    </ThemedText>
                  ) : null}
                  <View style={styles.tags}>
                    <Tag label={q.kind} />
                    <Tag
                      label={q.required ? t.requiredTag : t.optionalTag}
                      tone={q.required ? 'warning' : 'info'}
                    />
                  </View>
                  {q.options?.length ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {q.options.join(', ')}
                    </ThemedText>
                  ) : null}
                </View>
              ))
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {t.questionsEmpty}
              </ThemedText>
            )}
          </Card>
        </View>

        <View style={wide ? styles.colSide : styles.stack}>
          <SectionTitle>{t.sections.overview}</SectionTitle>
          <Card>
            <KeyValue
              label={t.capacityLabel}
              value={
                liveData.seat_limit !== null && liveData.seat_limit !== undefined
                  ? t.capacitySeats(liveData.seat_limit)
                  : t.capacityUnlimited
              }
            />
            <KeyValue
              label={t.guestsLabel}
              value={liveData.guests_allowed ? t.guestsAllowed : t.guestsNotAllowed}
            />
            <KeyValue
              label={t.lateRegLabel}
              value={liveData.late_registration ? t.lateRegAllowed : t.lateRegClosed}
            />
            <KeyValue
              label={t.helperLimitLabel}
              value={t.helperLimitValue(liveData.helper_limit)}
            />
            <KeyValue
              label={t.certRuleLabel}
              value={t.certMinDaysValue(liveData.cert_min_days)}
            />
          </Card>

          <SectionTitle>{t.sections.team}</SectionTitle>
          <Card>
            <ThemedText type="smallBold">{t.helperLimit(liveData.helper_limit)}</ThemedText>
            {!team ? (
              <SkeletonList />
            ) : team.length ? (
              team.map((member) => (
                <View key={member.user_id} style={[styles.rowBlock, { borderColor: theme.border }]}>
                  <ThemedText type="smallBold">
                    {member.full_name ?? strings.team.noName} · {member.role}
                    {member.is_team_lead ? ' (lead)' : ''}
                  </ThemedText>
                  {member.id_ending ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {strings.team.idEnding(member.id_ending)}
                    </ThemedText>
                  ) : null}
                </View>
              ))
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {t.teamEmpty}
              </ThemedText>
            )}
          </Card>
          {decisionPanel}
        </View>
      </View>
    </>
  );
}

function SampleEventDossier({
  dossier,
  wide,
  decisionPanel,
}: {
  dossier: SampleReviewEvent;
  wide: boolean;
  decisionPanel: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <>
      <Card>
        <View style={styles.headerRow}>
          <Badge badge={badgeFor(dossier.title)} size={64} onWhite />
          <View style={styles.flex}>
            <View style={styles.tags}>
              <Tag label={t.levels[dossier.level]} />
              {dossier.overdue ? <Tag label={t.overdue} tone="warning" /> : null}
            </View>
            <ThemedText type="title">{dossier.title}</ThemedText>
            <ThemedText type="smallBold">{dossier.scopeLabel}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t.submittedBy(dossier.requesterName, dossier.requesterRoleLabel, dossier.submittedAt)}
            </ThemedText>
          </View>
        </View>
      </Card>

      <View style={wide ? styles.twoCol : styles.stack}>
        <View style={wide ? styles.colMain : styles.stack}>
          <SectionTitle>{t.sections.schedule}</SectionTitle>
          <Card>
            {dossier.days.map((d) => (
              <View key={d.dayNumber} style={[styles.rowBlock, { borderColor: theme.border }]}>
                <ThemedText type="smallBold">
                  {t50Admin.registrations.dayLabel(d.dayNumber)} · {d.dateLabel} ·{' '}
                  {strings.events.istTime(d.timeRange)}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {d.title}
                </ThemedText>
              </View>
            ))}
          </Card>

          <SectionTitle>{t.sections.venue}</SectionTitle>
          <Card>
            <ThemedText type="heading">{dossier.venue}</ThemedText>
            {isValidHttpUrl(dossier.mapLink) ? (
              <Button
                label={t.openMap}
                icon="pin"
                variant="secondary"
                onPress={() => {
                  Linking.openURL(dossier.mapLink.trim()).catch(() => undefined);
                }}
              />
            ) : null}
          </Card>

          <SectionTitle>{t.sections.about}</SectionTitle>
          <Card>
            <ThemedText>{dossier.about}</ThemedText>
          </Card>

          <SectionTitle>{t.sections.agenda}</SectionTitle>
          <Card>
            {dossier.agenda.map((item) => (
              <View key={`${item.time}-${item.session}`} style={[styles.rowBlock, { borderColor: theme.border }]}>
                <ThemedText type="smallBold">{item.time}</ThemedText>
                <ThemedText type="small">{item.session}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {item.room}
                </ThemedText>
              </View>
            ))}
          </Card>

          <SectionTitle>{t.sections.speakers}</SectionTitle>
          <Card>
            {dossier.speakers.map((sp) => (
              <View key={sp.name} style={[styles.rowBlock, { borderColor: theme.border }]}>
                <ThemedText type="smallBold">{sp.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {sp.role}
                </ThemedText>
                <ThemedText type="small">{sp.topic}</ThemedText>
              </View>
            ))}
          </Card>
        </View>

        <View style={wide ? styles.colSide : styles.stack}>
          <SectionTitle>{t.sections.overview}</SectionTitle>
          <Card>
            <KeyValue
              label={t.capacityLabel}
              value={dossier.capacity !== null ? t.capacitySeats(dossier.capacity) : t.capacityUnlimited}
            />
            <KeyValue
              label={t.guestsLabel}
              value={dossier.guestsAllowed ? t.guestsAllowed : t.guestsNotAllowed}
            />
            <KeyValue
              label={t.lateRegLabel}
              value={dossier.lateRegistration ? t.lateRegAllowed : t.lateRegClosed}
            />
            <KeyValue label={t.certRuleLabel} value={dossier.certRule} />
            <KeyValue
              label={t.feedbackLabel}
              value={dossier.feedbackEnabled ? t.feedbackOn : t.feedbackOff}
            />
          </Card>

          <SectionTitle>{t.sections.questions}</SectionTitle>
          <Card>
            {dossier.questions.map((q) => (
              <View key={q.id} style={[styles.rowBlock, { borderColor: theme.border }]}>
                <ThemedText type="smallBold">{q.prompt}</ThemedText>
                <View style={styles.tags}>
                  <Tag label={q.type} />
                  <Tag
                    label={q.required ? t.requiredTag : t.optionalTag}
                    tone={q.required ? 'warning' : 'info'}
                  />
                </View>
              </View>
            ))}
          </Card>

          <SectionTitle>{t.sections.team}</SectionTitle>
          <Card>
            <ThemedText type="smallBold">{t.helperLimit(dossier.helperLimit)}</ThemedText>
            {dossier.team.map((member) => (
              <View key={`${member.name}-${member.idEnding}`} style={[styles.rowBlock, { borderColor: theme.border }]}>
                <ThemedText type="smallBold">
                  {member.name} · {member.role}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {strings.team.idEnding(member.idEnding)}
                </ThemedText>
              </View>
            ))}
          </Card>

          {decisionPanel}
        </View>
      </View>
    </>
  );
}

export default function ReviewEventDossierScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const wide = useWide();
  const isSample = SAMPLES_ENABLED && (!id || id.startsWith('sample-'));
  const liveId = !id || id.startsWith('sample-') ? '' : id;

  const access = usePortalAccess();
  const profile = useMyProfile();
  const myClubs = useClubs();
  const myRoles = useMyRoles();
  const canReviewQuery = useCanReviewEvent(liveId);
  const canReview = isSample || canReviewQuery.data === true;
  const liveEvent = useReviewEvent(liveId, !isSample && canReviewQuery.data === true);
  const liveTeam = useEventTeam(liveId, !isSample && canReviewQuery.data === true);
  const decide = useDecide();

  const initialSample =
    SAMPLE_REVIEW_EVENTS.find((item) => item.id === id) ?? SAMPLE_REVIEW_EVENTS[0];
  const [selectedSampleId, setSelectedSampleId] = useState(initialSample.id);
  const [simulateOwn, setSimulateOwn] = useState<boolean | null>(null);
  const [emergencyOverride, setEmergencyOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [decision, setDecision] = useState<DecisionState>(null);

  const sampleDossier: SampleReviewEvent =
    SAMPLE_REVIEW_EVENTS.find((item) => item.id === selectedSampleId) ?? SAMPLE_REVIEW_EVENTS[0];
  const liveData = !isSample ? liveEvent.data : null;

  // Approval waits for the team and for everything the own-request check reads.
  const checks = [liveEvent, liveTeam, profile, myClubs, myRoles];
  const checkError = canReview && !isSample ? checks.find((check) => check.isError)?.error : null;
  const approveReady = isSample || checks.every((check) => !!check.data && !check.isError);

  const myUserId = profile.data?.id;
  const onEventAdminTeam = (liveTeam.data ?? []).some(
    (member) => member.user_id === myUserId && member.role === 'event_admin'
  );
  const onClubTeam = !!liveData?.club_id && (
    (myClubs.data ?? []).some((club) => club.id === liveData.club_id && (club.onTeam || club.lead_id === myUserId)) ||
    (myRoles.data ?? []).some((role) => role.role === 'club_admin' && role.scope_id === liveData.club_id)
  );
  const isOwnRequest = isSample
    ? simulateOwn !== null
      ? simulateOwn
      : sampleDossier.isOwnRequest
    : !!myUserId && (liveData?.creator_id === myUserId || onEventAdminTeam || onClubTeam);

  const canUseEmergencyOverride = isSample || access.isSuperAdmin;
  const overrideReasonValid = overrideReason.trim().length >= 3;
  const selfBlocked = isOwnRequest && !(canUseEmergencyOverride && emergencyOverride && overrideReasonValid);
  const needsWebNotice = !wide || Platform.OS !== 'web';
  const isLoading =
    !isSample &&
    (canReviewQuery.isPending || (canReviewQuery.data === true && liveEvent.isPending) || profile.isPending);
  const isPendingStatus = isSample ? true : liveData?.status === 'pending';
  const liveStatusKey = liveData?.status ?? '';
  const liveStatusLabel = strings.portal.status[liveStatusKey] ?? liveStatusKey;
  const activeTitle = isSample ? sampleDossier.title : (liveData?.title ?? '');

  function resetFormForSample(nextId: string) {
    setSelectedSampleId(nextId);
    setSimulateOwn(null);
    setEmergencyOverride(false);
    setOverrideReason('');
    setRemarks('');
    setDecision(null);
  }

  function handleApprove() {
    if (!approveReady || selfBlocked || !isPendingStatus) return;
    const reasonUsed = isOwnRequest && emergencyOverride ? overrideReason.trim() : undefined;
    const trimmedRemarks = remarks.trim();
    const combinedRemarks =
      reasonUsed && trimmedRemarks
        ? `${reasonUsed} — ${trimmedRemarks}`
        : reasonUsed || trimmedRemarks;
    if (!isSample && liveData?.id) {
      decide.mutate(
        {
          kind: 'event',
          id: liveData.id,
          approve: true,
          remarks: combinedRemarks,
        },
        {
          onSuccess: () =>
            setDecision({
              kind: 'approved',
              title: activeTitle,
              overrideReason: reasonUsed,
            }),
        }
      );
      return;
    }
    setDecision({ kind: 'approved', title: activeTitle, overrideReason: reasonUsed });
  }

  function handleReturn() {
    const trimmed = remarks.trim();
    if (!trimmed || !isPendingStatus) return;
    if (!isSample && liveData?.id) {
      decide.mutate(
        { kind: 'event', id: liveData.id, approve: false, remarks: trimmed },
        {
          onSuccess: () => setDecision({ kind: 'returned', title: activeTitle, comment: trimmed }),
        }
      );
      return;
    }
    setDecision({ kind: 'returned', title: activeTitle, comment: trimmed });
  }

  const decisionPanel = (
    <DecisionPanel
      isSample={isSample}
      isOwnRequest={isOwnRequest}
      canUseEmergencyOverride={canUseEmergencyOverride}
      isPendingStatus={isPendingStatus}
      approveReady={approveReady}
      statusLabel={liveStatusLabel}
      simulateOwn={simulateOwn}
      onSimulateOwnChange={(next) => {
        setSimulateOwn(next);
        if (!next) {
          setEmergencyOverride(false);
          setOverrideReason('');
        }
      }}
      emergencyOverride={emergencyOverride}
      onEmergencyOverrideChange={setEmergencyOverride}
      overrideReason={overrideReason}
      onOverrideReasonChange={setOverrideReason}
      remarks={remarks}
      onRemarksChange={setRemarks}
      selfBlocked={selfBlocked}
      decision={decision}
      onResetDecision={() => setDecision(null)}
      onApprove={handleApprove}
      onReturn={handleReturn}
      decideError={decide.error}
      approving={decide.isPending && decide.variables?.approve === true}
      returning={decide.isPending && decide.variables?.approve === false}
    />
  );

  return (
    <Screen title={t.title} backTo="/manage" width={wide ? MaxContentWidth : ReadingWidth}>
      {needsWebNotice ? (
        <Notice tone="warning">
          {w.notice} {w.hint}
        </Notice>
      ) : null}

      {isLoading ? <SkeletonList /> : null}

      {!isLoading && canReviewQuery.error && !isSample ? (
        <Notice tone="danger">{errorMessage(canReviewQuery.error)}</Notice>
      ) : null}

      {!isLoading && !canReviewQuery.error && !canReview ? <Notice tone="warning">{t.noAccess}</Notice> : null}

      {!isLoading && canReview && !isSample && liveEvent.error ? (
        <Notice tone="danger">{errorMessage(liveEvent.error)}</Notice>
      ) : null}

      {!isLoading && checkError ? (
        <>
          {liveEvent.error ? null : <Notice tone="danger">{errorMessage(checkError)}</Notice>}
          <Button
            label={strings.common.retry}
            variant="secondary"
            onPress={() => {
              checks.filter((check) => check.isError).forEach((check) => void check.refetch());
            }}
          />
        </>
      ) : null}

      {!isLoading && canReview && !isSample && !liveEvent.error && !liveData ? (
        <Notice>{t.notFound}</Notice>
      ) : null}

      {!isLoading && canReview && isSample ? (
        <>
          <View style={styles.sampleBar}>
            <View style={styles.tags}>
              <Tag label={w.sampleBadge} />
            </View>
            <ChipGroup
              label={t.sampleSwitcherLabel}
              options={SAMPLE_REVIEW_EVENTS.map((ev) => ({
                value: ev.id,
                label: `${t.levels[ev.level]}: ${ev.title}`,
              }))}
              value={selectedSampleId}
              onChange={resetFormForSample}
            />
          </View>
          <SampleEventDossier dossier={sampleDossier} wide={wide} decisionPanel={decisionPanel} />
        </>
      ) : null}

      {!isLoading && canReview && !isSample && liveData ? (
        <LiveEventDossier liveData={liveData} team={liveTeam.data} wide={wide} decisionPanel={decisionPanel} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  flexBtn: { flex: 1 },
  sampleBar: { gap: Spacing.two },
  headerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  twoCol: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.four },
  colMain: { flex: 3, gap: Spacing.two },
  colSide: { flex: 2, gap: Spacing.two },
  stack: { gap: Spacing.two },
  rowBlock: { gap: 2, paddingVertical: Spacing.one, borderBottomWidth: 1 },
  kvRow: { flexDirection: 'row', gap: Spacing.two, paddingVertical: 2 },
  kvLabel: { width: 130 },
  overrideBox: { gap: Spacing.two },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
