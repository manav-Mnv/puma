import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import {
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
import { useEvent } from '@/lib/api/events';
import { usePortalAccess } from '@/lib/api/portal';
import {
  useEventRegistrations,
  useExportEventRegistrations,
  type RegistrationRow,
} from '@/lib/api/questions';
import { useCanSeeRegistrations, useMyRoles } from '@/lib/api/roles';
import { useIsEventOrganizer } from '@/lib/api/tickets';
import { shareCsv, toCsv } from '@/lib/csv';
import { formatDateTime } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage } from '@/lib/strings';
import { t50Admin } from '@/lib/strings/t50-admin';

type RoleView = 'admin' | 'coordinator' | 'volunteer';
type StatusFilter = 'all' | 'registered' | 'waiting';
type DayFilter = 'all' | 1 | 2;
type ResidenceFilter = 'all' | 'Hosteller' | 'Day scholar' | 'Guest';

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

function formatLiveRegistration(row: RegistrationRow): SampleRegistration {
  const residence: SampleRegistration['residence'] = row.is_guest
    ? 'Guest'
    : row.residence === 'hosteller'
      ? 'Hosteller'
      : row.residence === 'day_scholar'
        ? 'Day scholar'
        : 'Guest';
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
    answers: Object.entries(row.answers ?? {}).map(([question, value]) => ({
      question,
      answer: Array.isArray(value)
        ? value.join(', ')
        : typeof value === 'boolean'
          ? value
            ? 'Yes'
            : 'No'
          : String(value ?? ''),
    })),
  };
}

function formatAttendance(days: number[]): string {
  if (!days.length) return t.noAttendance;
  return days.map((d) => t.dayAttended(d)).join(' · ');
}

function AdminRow({ item }: { item: SampleRegistration }) {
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
          {t.phoneLabel}: {item.phone} · {t.residenceLabel}: {item.residence}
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

function CoordinatorRow({ item }: { item: SampleRegistration }) {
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

function VolunteerRow({ item }: { item: SampleRegistration }) {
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
  const isSample = !id || id.startsWith('sample-');
  const liveId = isSample ? '' : id;
  const access = usePortalAccess();
  const event = useEvent(isSample ? undefined : id);
  const canSee = useCanSeeRegistrations(liveId);
  const organizer = useIsEventOrganizer(isSample ? undefined : id);
  const myRoles = useMyRoles();

  const [roleView, setRoleView] = useState<RoleView>('admin');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [dayFilter, setDayFilter] = useState<DayFilter>('all');
  const [residenceFilter, setResidenceFilter] = useState<ResidenceFilter>('all');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);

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
  const liveRegistrations = useEventRegistrations(liveId, {
    search: search.trim(),
    limit: 200,
    enabled: liveRosterEnabled,
  });
  const exportMutation = useExportEventRegistrations(liveId);
  const activeRoleView: RoleView = isSample ? roleView : hasElevatedRole ? 'admin' : 'coordinator';
  const needsWebNotice = !wide || Platform.OS !== 'web';
  const backTo = isSample ? ('/manage' as const) : ({ pathname: '/event/[id]', params: { id } } as const);

  const sourceRows = useMemo(() => {
    if (isSample) return SAMPLE_EVENT_REGISTRATIONS;
    return (liveRegistrations.data ?? []).map(formatLiveRegistration);
  }, [isSample, liveRegistrations.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sourceRows.filter((reg) => {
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
  }, [activeRoleView, dayFilter, residenceFilter, search, sourceRows, statusFilter]);

  const totalRegistered = sourceRows.filter((r) => r.status === 'registered').length;
  const totalWaiting = sourceRows.filter((r) => r.status === 'waiting').length;

  async function handleDownloadCsv() {
    if (activeRoleView !== 'admin') return;
    if (isSample && !filtered.length) return;
    if (!isSample && !sourceRows.length) return;
    setExportError(null);
    setExporting(true);
    const filename = `edge-registrations-${(id ?? 'sample').slice(0, 12)}.csv`;
    try {
      const exportSource = isSample
        ? filtered
        : (await exportMutation.mutateAsync()).map(formatLiveRegistration);
      const rows = exportSource.map((reg) => ({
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
                onChangeText={setSearch}
                autoCapitalize="none"
                autoCorrect={false}
              />

              {activeRoleView !== 'volunteer' ? (
                <View style={styles.filters}>
                  <ChipGroup
                    label={t.statusFilterLabel}
                    options={STATUS_OPTIONS}
                    value={statusFilter}
                    onChange={setStatusFilter}
                  />
                  <ChipGroup
                    label={t.dayFilterLabel}
                    options={DAY_OPTIONS}
                    value={dayFilter}
                    onChange={setDayFilter}
                  />
                  {activeRoleView === 'admin' ? (
                    <ChipGroup
                      label={t.residenceFilterLabel}
                      options={RESIDENCE_OPTIONS}
                      value={residenceFilter}
                      onChange={setResidenceFilter}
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
                      disabled={!filtered.length}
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

              {!isSample && liveRegistrations.isPending ? <SkeletonList /> : null}
              {!isSample && liveRegistrations.error ? (
                <Notice tone="danger">{errorMessage(liveRegistrations.error)}</Notice>
              ) : null}

              {(isSample || (!liveRegistrations.isPending && !liveRegistrations.error)) ? (
                <>
                  <SectionTitle>
                    {t.summary(filtered.length, sourceRows.length, totalRegistered, totalWaiting)}
                  </SectionTitle>

                  {!filtered.length ? (
                    <Notice>{!isSample && !sourceRows.length ? t.emptyLive : t.empty}</Notice>
                  ) : null}

                  <View style={styles.list}>
                    {filtered.map((item) =>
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
