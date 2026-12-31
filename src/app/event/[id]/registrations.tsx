import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import {
  SAMPLES_ENABLED,
  SAMPLE_EVENT_REGISTRATIONS,
  type SampleRegistration,
} from '@/components/sample-t50-admin-data';
import { Card, Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useEventDays } from '@/lib/api/days';
import { useEvent } from '@/lib/api/events';
import { usePortalAccess } from '@/lib/api/portal';
import {
  useAllEventRegistrations,
  useEventQuestions,
  useExportEventRegistrations,
  type RegistrationRow,
} from '@/lib/api/questions';
import { useCanSeeRegistrations, useMyRoles } from '@/lib/api/roles';
import { useIsEventOrganizer } from '@/lib/api/tickets';
import { shareCsv, toCsv } from '@/lib/csv';
import { formatDateTime } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';
import { t50Admin } from '@/lib/strings/t50-admin';

type RoleView = 'admin' | 'coordinator' | 'volunteer';
type StatusFilter = 'all' | 'registered' | 'waiting';
type DayFilter = 'all' | number;
type ResidenceFilter = 'all' | 'Hosteller' | 'Day scholar' | 'Guest';
type DisplayResidence = 'Hosteller' | 'Day scholar' | 'Guest' | 'Unknown';
type DisplayRegistration = Omit<SampleRegistration, 'residence'> & { residence: DisplayResidence };

const PAGE_SIZE = 50;

type AuditEntry = {
  id: string;
  when: string;
  filename: string;
  rows: number;
  roleLabel: string;
};

const t = t50Admin.registrations;
const w = t50Admin.webFirst;

const ROLE_OPTIONS: { value: RoleView; label: string }[] = [
  { value: 'admin', label: t.roles.admin },
  { value: 'coordinator', label: t.roles.coordinator },
  { value: 'volunteer', label: t.roles.volunteer },
];

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: t.statusOptions.all },
  { value: 'registered', label: t.statusOptions.registered },
  { value: 'waiting', label: t.statusOptions.waiting },
];

const DAY_OPTIONS: { value: DayFilter; label: string }[] = [
  { value: 'all', label: t.dayAll },
  { value: 1, label: t.dayLabel(1) },
  { value: 2, label: t.dayLabel(2) },
];

const RESIDENCE_OPTIONS: { value: ResidenceFilter; label: string }[] = [
  { value: 'all', label: t.residenceOptions.all },
  { value: 'Hosteller', label: t.residenceOptions.Hosteller },
  { value: 'Day scholar', label: t.residenceOptions['Day scholar'] },
  { value: 'Guest', label: t.residenceOptions.Guest },
];

const CSV_FORMULA_PREFIX = /^[\t\r ]*[=+\-@]/;

function csvSafe(value: unknown): string {
  const text = String(value ?? '');
  return CSV_FORMULA_PREFIX.test(text) ? `'${text}` : text;
}

function formatLiveRegistration(
  row: RegistrationRow,
  questionLabels: Map<string, string>,
): DisplayRegistration {
  const residence: DisplayResidence = row.is_guest
    ? 'Guest'
    : row.residence === 'hosteller'
      ? 'Hosteller'
      : row.residence === 'day_scholar'
        ? 'Day scholar'
        : 'Unknown';
  return {
    id: row.user_id,
    fullName: row.full_name ?? '—',
    isGuest: row.is_guest,
    studentId: row.student_id,
    guestCollege: row.college,
    institute: row.institute ?? '—',
    department: row.department ?? '—',
    programme: row.programme ?? '—',
    batch: row.batch !== null ? String(row.batch) : '—',
    semester: row.semester ?? 0,
    phone: row.phone ?? '—',
    residence,
    status: row.status === 'waiting' ? 'waiting' : 'registered',
    daysAttended: row.days_attended ?? [],
    answers: Object.entries(row.answers ?? {}).map(([questionId, value]) => ({
      question: questionLabels.get(questionId) ?? t.archivedQuestion,
      answer: Array.isArray(value)
        ? value.join(', ')
        : typeof value === 'boolean'
          ? value
            ? t.answerYes
            : t.answerNo
          : String(value ?? ''),
    })),
  };
}

function residenceLabel(residence: DisplayResidence): string {
  if (residence === 'Unknown') return t.residenceUnknown;
  return t.residenceOptions[residence];
}

function formatAttendance(days: number[]): string {
  if (!days.length) return t.noAttendance;
  return days.map((d) => t.dayAttended(d)).join(' · ');
}

function AdminRow({ item }: { item: DisplayRegistration }) {
  const theme = useTheme();
  return (
    <Card>
      <View style={styles.rowHeader}>
        <Badge badge={badgeFor(item.fullName, 'person')} size={44} onWhite />
        <View style={styles.flex}>
          <ThemedText type="heading">{item.fullName}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {item.isGuest
              ? `${t.guestCollegeLabel}: ${item.guestCollege ?? ''}`
              : `${t.studentIdLabel}: ${item.studentId ?? ''}`}
          </ThemedText>
        </View>
        <View style={styles.tags}>
          <Tag label={item.isGuest ? t.guestTag : t.parulTag} />
          <Tag
            label={t.statusOptions[item.status]}
            tone={item.status === 'registered' ? 'success' : 'warning'}
          />
        </View>
      </View>

      <View style={[styles.detailGrid, { borderColor: theme.border }]}>
        <ThemedText type="small">
          {t.instituteLabel}: {item.institute} · {t.departmentLabel}: {item.department}
        </ThemedText>
        <ThemedText type="small">
          {t.programmeLabel}: {item.programme} · {t.batchSemester(item.batch, item.semester)}
        </ThemedText>
        <ThemedText type="small">
          {t.phoneLabel}: {item.phone} · {t.residenceLabel}: {residenceLabel(item.residence)}
        </ThemedText>
        <ThemedText type="smallBold">
          {t.attendanceLabel}: {formatAttendance(item.daysAttended)}
        </ThemedText>
      </View>

      <View style={styles.answersBox}>
        <ThemedText type="smallBold">{t.answersTitle}</ThemedText>
        {item.answers.length ? (
          item.answers.map((qa) => (
            <ThemedText key={qa.question} type="small" themeColor="textSecondary">
              {qa.question}: {qa.answer}
            </ThemedText>
          ))
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            {t.noAnswers}
          </ThemedText>
        )}
      </View>
    </Card>
  );
}

function CoordinatorRow({ item }: { item: DisplayRegistration }) {
  return (
    <Card>
      <View style={styles.rowHeader}>
        <Badge badge={badgeFor(item.fullName, 'person')} size={44} onWhite />
        <View style={styles.flex}>
          <ThemedText type="heading">{item.fullName}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {item.isGuest ? item.guestCollege : `${item.programme} · ${item.department}`}
          </ThemedText>
          <ThemedText type="smallBold">
            {t.attendanceLabel}: {formatAttendance(item.daysAttended)}
          </ThemedText>
        </View>
        <Tag
          label={t.statusOptions[item.status]}
          tone={item.status === 'registered' ? 'success' : 'warning'}
        />
      </View>
    </Card>
  );
}

function VolunteerRow({ item }: { item: DisplayRegistration }) {
  return (
    <Card>
      <View style={styles.rowHeader}>
        <Badge badge={badgeFor(item.fullName, 'person')} size={44} onWhite />
        <View style={styles.flex}>
          <ThemedText type="heading">{item.fullName}</ThemedText>
        </View>
      </View>
    </Card>
  );
}

export default function EventRegistrationsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const wide = useWide();
  const isSample = SAMPLES_ENABLED && (!id || id.startsWith('sample-'));
  const liveId = !id || id.startsWith('sample-') ? '' : id;
  const access = usePortalAccess();
  const event = useEvent(isSample || !liveId ? undefined : liveId);
  const eventDays = useEventDays(liveId);
  const eventQuestions = useEventQuestions(liveId);
  const canSee = useCanSeeRegistrations(liveId);
  const organizer = useIsEventOrganizer(isSample || !liveId ? undefined : liveId);
  const myRoles = useMyRoles();

  const [roleView, setRoleView] = useState<RoleView>('admin');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [dayFilter, setDayFilter] = useState<DayFilter>('all');
  const [residenceFilter, setResidenceFilter] = useState<ResidenceFilter>('all');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);

  const questionLabels = useMemo(
    () => new Map((eventQuestions.data ?? []).map((q) => [q.id, q.label])),
    [eventQuestions.data],
  );

  const hasElevatedRole =
    access.isSuperAdmin ||
    organizer.data === true ||
    (myRoles.data ?? []).some(
      (r) =>
        r.role === 'super_admin' ||
        r.role === 'admin' ||
        r.role === 'club_admin' ||
        (r.role === 'event_admin' && r.scope_id === liveId)
    );
  const hasRealAccess = canSee.data === true;
  const canRenderContent = isSample || hasRealAccess;
  const isLoadingAccess = !isSample && (event.isPending || canSee.isPending || organizer.isPending);
  const liveRosterEnabled = !isSample && hasRealAccess && hasElevatedRole;
  const liveRegistrations = useAllEventRegistrations(liveId, liveRosterEnabled);
  // The list and the CSV need all three: rows, question labels and event days.
  const sources = [liveRegistrations, eventQuestions, eventDays];
  const sourceError = sources.find((source) => source.isError)?.error;
  const sourcesReady = isSample || sources.every((source) => !!source.data && !source.isError);
  const exportMutation = useExportEventRegistrations(liveId);
  const activeRoleView: RoleView = isSample ? roleView : hasElevatedRole ? 'admin' : 'coordinator';
  const needsWebNotice = !wide || Platform.OS !== 'web';
  const backTo = isSample || !liveId ? ('/manage' as const) : ({ pathname: '/event/[id]', params: { id: liveId } } as const);

  const sourceRows: DisplayRegistration[] = useMemo(() => {
    if (isSample) return SAMPLE_EVENT_REGISTRATIONS;
    return (liveRegistrations.data ?? []).map((row) => formatLiveRegistration(row, questionLabels));
  }, [isSample, liveRegistrations.data, questionLabels]);

  const dayOptions = useMemo<{ value: DayFilter; label: string }[]>(() => {
    if (isSample) {
      const sampleDays = Array.from(new Set(sourceRows.flatMap((r) => r.daysAttended))).sort((a, b) => a - b);
      return [{ value: 'all', label: t.dayAll }, ...sampleDays.map((d) => ({ value: d, label: t.dayLabel(d) }))];
    }
    const realDays = eventDays.data ?? [];
    if (realDays.length) {
      return [
        { value: 'all', label: t.dayAll },
        ...realDays.map((d) => ({ value: d.day_no, label: d.label || t.dayLabel(d.day_no) })),
      ];
    }
    return DAY_OPTIONS;
  }, [isSample, sourceRows, eventDays.data]);

  const applyFilters = useCallback((rows: DisplayRegistration[]) => {
    const q = search.trim().toLowerCase();
    return rows.filter((reg) => {
      if (activeRoleView !== 'volunteer') {
        if (statusFilter !== 'all' && reg.status !== statusFilter) return false;
        if (dayFilter !== 'all' && !reg.daysAttended.includes(dayFilter)) return false;
      }
      if (activeRoleView === 'admin' && residenceFilter !== 'all' && reg.residence !== residenceFilter) {
        return false;
      }
      if (!q) return true;
      if (activeRoleView === 'volunteer') {
        return reg.fullName.toLowerCase().includes(q);
      }
      if (activeRoleView === 'coordinator') {
        return [reg.fullName, reg.programme, reg.department, reg.guestCollege ?? '']
          .join(' ')
          .toLowerCase()
          .includes(q);
      }
      return [
        reg.fullName,
        reg.studentId ?? '',
        reg.guestCollege ?? '',
        reg.institute,
        reg.department,
        reg.programme,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [activeRoleView, dayFilter, residenceFilter, search, statusFilter]);

  const filtered = useMemo(() => applyFilters(sourceRows), [applyFilters, sourceRows]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  const totalRegistered = sourceRows.filter((r) => r.status === 'registered').length;
  const totalWaiting = sourceRows.filter((r) => r.status === 'waiting').length;

  async function handleDownloadCsv() {
    if (activeRoleView !== 'admin' || !sourcesReady || !filtered.length) return;
    setExportError(null);
    setExporting(true);
    const filename = `edge-registrations-${(id ?? 'sample').slice(0, 12)}.csv`;
    try {
      // The call records the download and returns the current rows, so a late cancellation
      // is not exported from the cached list. The filters on screen still apply.
      const current = isSample
        ? sourceRows
        : (await exportMutation.mutateAsync()).map((row) => formatLiveRegistration(row, questionLabels));
      const rows = applyFilters(current).map((reg) => ({
        name: csvSafe(reg.fullName),
        type: csvSafe(reg.isGuest ? t.guestTag : t.parulTag),
        student_id_or_college: csvSafe(reg.isGuest ? (reg.guestCollege ?? '') : (reg.studentId ?? '')),
        institute: csvSafe(reg.institute),
        department: csvSafe(reg.department),
        programme: csvSafe(reg.programme),
        batch: csvSafe(reg.batch),
        semester: reg.semester,
        phone: csvSafe(reg.phone),
        residence: csvSafe(reg.residence),
        status: csvSafe(reg.status),
        days_attended: csvSafe(reg.daysAttended.join(', ')),
        answers: csvSafe(reg.answers.map((a) => `${a.question}: ${a.answer}`).join(' | ')),
      }));
      await shareCsv(filename, toCsv(rows));
      setAuditLog((prev) => [
        {
          id: `${Date.now()}-${prev.length}`,
          when: formatDateTime(new Date().toISOString()),
          filename,
          rows: rows.length,
          roleLabel: t.roles[activeRoleView],
        },
        ...prev,
      ]);
    } catch {
      setExportError(t.csvError);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Screen title={t.title} backTo={backTo} width={wide ? MaxContentWidth : ReadingWidth}>
      {needsWebNotice ? (
        <Notice tone="warning">
          {w.notice} {w.hint}
        </Notice>
      ) : null}

      {isLoadingAccess ? <SkeletonList /> : null}

      {!isLoadingAccess && canSee.error && !isSample ? (
        <Notice tone="danger">{errorMessage(canSee.error)}</Notice>
      ) : null}

      {!isLoadingAccess && !canSee.error && !canRenderContent ? <Notice tone="warning">{t.noAccess}</Notice> : null}

      {!isLoadingAccess && canRenderContent ? (
        <>
          <View style={styles.metaRow}>
            <Tag label={isSample ? w.sampleBadge : t.liveBadge} />
            {event.data?.title ? <ThemedText type="heading">{event.data.title}</ThemedText> : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {isSample ? w.sampleNotice : t.liveNotice}
          </ThemedText>

          {isSample ? (
            <ChipGroup
              label={t.roleViewLabel}
              options={ROLE_OPTIONS}
              value={roleView}
              onChange={(next) => {
                setRoleView(next);
                setExportError(null);
              }}
            />
          ) : null}
          <Notice>{!isSample && !hasElevatedRole ? t.coordinatorNotice : t.roleDescriptions[activeRoleView]}</Notice>

          {isSample || hasElevatedRole ? (
            <>
              <TextField
                label={t.searchLabel}
                placeholder={t.searchPlaceholder}
                icon="search"
                value={search}
                onChangeText={(next) => {
                  setSearch(next);
                  setPage(0);
                }}
                autoCapitalize="none"
                autoCorrect={false}
              />

              {activeRoleView !== 'volunteer' ? (
                <View style={styles.filters}>
                  <ChipGroup
                    label={t.statusFilterLabel}
                    options={STATUS_OPTIONS}
                    value={statusFilter}
                    onChange={(next) => {
                      setStatusFilter(next);
                      setPage(0);
                    }}
                  />
                  <ChipGroup
                    label={t.dayFilterLabel}
                    options={dayOptions}
                    value={dayFilter}
                    onChange={(next) => {
                      setDayFilter(next);
                      setPage(0);
                    }}
                  />
                  {activeRoleView === 'admin' ? (
                    <ChipGroup
                      label={t.residenceFilterLabel}
                      options={RESIDENCE_OPTIONS}
                      value={residenceFilter}
                      onChange={(next) => {
                      setResidenceFilter(next);
                      setPage(0);
                    }}
                    />
                  ) : null}
                </View>
              ) : null}

              {activeRoleView === 'admin' ? (
                <Card>
                  <View style={styles.exportRow}>
                    <Button
                      label={t.downloadCsv}
                      icon="download"
                      variant="secondary"
                      disabled={!sourcesReady || !filtered.length}
                      loading={exporting}
                      onPress={() => {
                        handleDownloadCsv().catch(() => undefined);
                      }}
                    />
                    <Button label={t.readPrivacy} variant="plain" onPress={() => router.push('/privacy')} />
                  </View>
                  <Notice tone="warning">{t.privacyNotice}</Notice>
                  {exportError ? <Notice tone="danger">{exportError}</Notice> : null}
                  {auditLog.length ? (
                    <View style={styles.auditBox}>
                      <ThemedText type="smallBold">{t.auditTitle}</ThemedText>
                      {auditLog.map((entry) => (
                        <ThemedText key={entry.id} type="small" themeColor="textSecondary">
                          {t.auditEntry(entry.when, entry.filename, entry.rows, entry.roleLabel)}
                        </ThemedText>
                      ))}
                    </View>
                  ) : null}
                </Card>
              ) : null}

              {!sourcesReady && !sourceError ? <SkeletonList /> : null}
              {!isSample && sourceError ? (
                <>
                  <Notice tone="danger">{errorMessage(sourceError)}</Notice>
                  <Button
                    label={strings.common.retry}
                    variant="secondary"
                    onPress={() => {
                      sources.filter((source) => source.isError).forEach((source) => void source.refetch());
                    }}
                  />
                </>
              ) : null}

              {sourcesReady ? (
                <>
                  <SectionTitle>
                    {t.summary(filtered.length, sourceRows.length, totalRegistered, totalWaiting)}
                  </SectionTitle>

                  {filtered.length > PAGE_SIZE ? (
                    <View style={styles.exportRow}>
                      <Button
                        label={t.previousPage}
                        variant="secondary"
                        disabled={currentPage === 0}
                        onPress={() => setPage(currentPage - 1)}
                      />
                      <ThemedText type="small">
                        {t.pageSummary(currentPage + 1, totalPages, filtered.length)}
                      </ThemedText>
                      <Button
                        label={t.nextPage}
                        variant="secondary"
                        disabled={currentPage + 1 >= totalPages}
                        onPress={() => setPage(currentPage + 1)}
                      />
                    </View>
                  ) : null}

                  {!filtered.length ? (
                    <Notice>{!isSample && !sourceRows.length ? t.emptyLive : t.empty}</Notice>
                  ) : null}

                  <View style={styles.list}>
                    {visible.map((item) =>
                      activeRoleView === 'admin' ? (
                        <AdminRow key={item.id} item={item} />
                      ) : activeRoleView === 'coordinator' ? (
                        <CoordinatorRow key={item.id} item={item} />
                      ) : (
                        <VolunteerRow key={item.id} item={item} />
                      )
                    )}
                  </View>
                </>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  filters: { gap: Spacing.two },
  exportRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  auditBox: { gap: 4, paddingTop: Spacing.one },
  list: { gap: Spacing.two },
  rowHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  detailGrid: { gap: 4, borderTopWidth: 1, paddingTop: Spacing.two, marginTop: Spacing.one },
  answersBox: { gap: 4, paddingTop: Spacing.one },
});
