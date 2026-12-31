import * as Print from 'expo-print';
import { router, type Href } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import {
  SAMPLES_ENABLED,
  SAMPLE_PENDING_QUESTIONS,
  SAMPLE_STUDENT_RECORD,
} from '@/components/sample-t51-rest-data';
import { Card, Notice, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { Paint, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Certificate } from '@/lib/api/certificates';
import type { MyActivityEvent } from '@/lib/api/days';
import type { ScopedRole } from '@/lib/api/platform.types';
import { formatEventDate } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';
import { t51Rest, type ClubTeamRoleKey } from '@/lib/strings/t51-rest';

const t = t51Rest.studentRecord;
const roleLabels = t51Rest.clubs.roles;

type RecordMode = 'sample' | 'live';
type RecordTab = 'events' | 'roles' | 'certificates';

type DisplayEventItem = {
  id: string;
  title: string;
  starts_at: string | null;
  venue: string;
  status: 'registered' | 'attended' | 'partial' | 'waiting';
  daysAttended: number;
  totalDays: number;
  pendingHref?: string;
};

type DisplayRoleItem = {
  id: string;
  roleLabel: string;
  where: string;
  kindLabel: string;
  period: string;
};

type DisplayCertItem = {
  id: string;
  serial: string;
  eventTitle: string;
  issuedAt: string;
  issuer: string;
};

type ExportPayload = {
  isSample: boolean;
  studentName: string;
  studentId: string;
  department: string | null;
  batch: string | null;
  events: DisplayEventItem[];
  roles: DisplayRoleItem[];
  certificates: DisplayCertItem[];
};

const MODE_OPTIONS = [
  { value: 'sample' as const, label: t.modeSample },
  { value: 'live' as const, label: t.modeLive },
];

const TAB_OPTIONS = [
  { value: 'events' as const, label: t.tabEvents },
  { value: 'roles' as const, label: t.tabRoles },
  { value: 'certificates' as const, label: t.tabCertificates },
];

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function buildRecordHtml(payload: ExportPayload): string {
  const generated = formatEventDate(new Date().toISOString());
  const eventRows = payload.events.length
    ? payload.events
        .map(
          (ev) =>
            `<tr><td>${escapeHtml(ev.title)}</td><td>${escapeHtml(ev.starts_at ? formatEventDate(ev.starts_at) : '')}</td><td>${escapeHtml(ev.venue)}</td><td>${escapeHtml(t.daysAttended(ev.daysAttended, ev.totalDays))}</td></tr>`
        )
        .join('')
    : `<tr><td colspan="4">${escapeHtml(t.exportNone)}</td></tr>`;

  const roleRows = payload.roles.length
    ? payload.roles
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.roleLabel)}</td><td>${escapeHtml(r.where)}</td><td>${escapeHtml(r.period)}</td></tr>`
        )
        .join('')
    : `<tr><td colspan="3">${escapeHtml(t.exportNone)}</td></tr>`;

  const certRows = payload.certificates.length
    ? payload.certificates
        .map(
          (c) =>
            `<tr><td>${escapeHtml(c.eventTitle)}</td><td>${escapeHtml(c.serial)}</td><td>${escapeHtml(formatEventDate(c.issuedAt))}</td></tr>`
        )
        .join('')
    : `<tr><td colspan="3">${escapeHtml(t.exportNone)}</td></tr>`;

  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(t.exportDocTitle)}</title>
<style>
  body { font-family: 'Rubik', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #101010; margin: 24px; }
  .header { border-bottom: 6px solid #FFD60A; padding-bottom: 12px; margin-bottom: 20px; }
  h1 { margin: 0 0 6px; font-size: 26px; }
  h2 { margin: 22px 0 8px; font-size: 16px; }
  p { margin: 4px 0; font-size: 13px; }
  .meta { font-size: 13px; color: #46411F; }
  .note { background: #FFF1A3; padding: 8px 12px; border-radius: 8px; margin-top: 10px; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; border-bottom: 1px solid #E2E0D6; padding: 8px 6px; }
</style></head>
<body>
  <div class="header">
    <h1>${escapeHtml(t.exportDocTitle)}</h1>
    <p><strong>${escapeHtml(t.exportStudentLabel)}:</strong> ${escapeHtml(payload.studentName)}${payload.studentId ? ` · <strong>${escapeHtml(t.exportIdLabel)}:</strong> ${escapeHtml(payload.studentId)}` : ''}</p>
    ${payload.department || payload.batch ? `<p class="meta">${payload.department ? `${escapeHtml(t.exportDeptLabel)}: ${escapeHtml(payload.department)}` : ''}${payload.department && payload.batch ? ' · ' : ''}${payload.batch ? `${escapeHtml(t.exportBatchLabel)}: ${escapeHtml(payload.batch)}` : ''}</p>` : ''}
    <p class="meta">${escapeHtml(t.exportGenerated(generated))}</p>
    ${payload.isSample ? `<div class="note">${escapeHtml(t.exportSampleNote)}</div>` : ''}
  </div>
  <h2>${escapeHtml(t.exportEventsHeading)}</h2>
  <table><tbody>${eventRows}</tbody></table>
  <h2>${escapeHtml(t.exportRolesHeading)}</h2>
  <table><tbody>${roleRows}</tbody></table>
  <h2>${escapeHtml(t.exportCertificatesHeading)}</h2>
  <table><tbody>${certRows}</tbody></table>
</body></html>`;
}

function buildRecordText(payload: ExportPayload): string {
  const attendedCount = payload.events.filter((e) => e.daysAttended > 0).length;
  const lines = [
    t.exportShareSummaryHeader(payload.studentName),
    t.exportSummaryLine(attendedCount, payload.roles.length, payload.certificates.length),
  ];
  if (payload.isSample) lines.push(t.exportSampleNote);
  return lines.join('\n');
}

async function exportActivityRecord(payload: ExportPayload): Promise<'ok' | 'popup_blocked'> {
  const html = buildRecordHtml(payload);
  if (Platform.OS === 'web') {
    const tab = window.open('', '_blank');
    if (!tab) return 'popup_blocked';
    let printed = false;
    const triggerPrint = () => {
      if (printed || tab.closed) return;
      printed = true;
      tab.print();
    };
    tab.document.write(html);
    tab.document.close();
    tab.focus();
    setTimeout(triggerPrint, 250);
    return 'ok';
  }
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: t.exportDocTitle,
    });
    return 'ok';
  }
  await Share.share({ title: t.exportDocTitle, message: buildRecordText(payload) });
  return 'ok';
}

function statusMeta(status: DisplayEventItem['status']) {
  switch (status) {
    case 'attended':
      return { label: t.statusAttended, tone: 'success' as const };
    case 'partial':
      return { label: t.statusPartial, tone: 'warning' as const };
    case 'waiting':
      return { label: t.statusWaiting, tone: 'warning' as const };
    default:
      return { label: t.statusRegistered, tone: 'info' as const };
  }
}

export type StudentRecordSectionProps = {
  studentName?: string | null;
  studentId?: string | null;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  activityEvents: MyActivityEvent[];
  scopedRoles: ScopedRole[];
  certificates: Certificate[];
};

function scopedRoleLabel({ role, scope_type }: ScopedRole): string {
  switch (role) {
    case 'super_admin':
      return strings.admin.roles.super_admin;
    case 'admin':
      if (scope_type === 'institute') return t.roleInstituteAdmin;
      if (scope_type === 'department') return t.roleDepartmentAdmin;
      return strings.admin.roles.admin;
    case 'club_admin':
      return roleLabels.club_admin;
    case 'event_admin':
      return t.roleEventAdmin;
    default:
      return roleLabels[role] ?? role;
  }
}

/**
 * Student activity record inside Profile (events attended, roles held, certificates).
 * Uses props from ProfileScreen so no extra Supabase client imports run in tests that mock ProfileScreen.
 */
export function StudentRecordSection({
  studentName,
  studentId,
  loading = false,
  error = null,
  onRetry,
  activityEvents,
  scopedRoles,
  certificates,
}: StudentRecordSectionProps) {
  const theme = useTheme();
  const [mode, setMode] = useState<RecordMode>('live');
  const [tab, setTab] = useState<RecordTab>('events');
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<{
    tone: 'success' | 'warning' | 'danger';
    text: string;
  } | null>(null);

  const liveEvents: DisplayEventItem[] = activityEvents.map((ev) => ({
    id: ev.id,
    title: ev.title,
    starts_at: ev.starts_at,
    venue: ev.venue,
    status: ev.status,
    daysAttended: ev.daysAttended,
    totalDays: ev.totalDays,
  }));

  const liveRoles: DisplayRoleItem[] = scopedRoles.map((r, index) => ({
    id: `${r.role}-${r.scope_type}-${r.scope_id ?? index}`,
    roleLabel: scopedRoleLabel(r),
    where: r.scope_name ?? strings.university,
    kindLabel: t.scopeKinds[r.scope_type],
    period: '',
  }));

  const liveCerts: DisplayCertItem[] = certificates.map((c) => ({
    id: c.id,
    eventTitle: c.snapshot.event_title,
    serial: c.serial,
    issuedAt: c.issued_at,
    issuer: c.snapshot.issuer,
  }));

  const isSample = SAMPLES_ENABLED && mode === 'sample';

  const events: DisplayEventItem[] = isSample ? SAMPLE_STUDENT_RECORD.events : liveEvents;
  const roles: DisplayRoleItem[] = isSample
    ? SAMPLE_STUDENT_RECORD.roles.map((r) => ({
        id: r.id,
        roleLabel: roleLabels[r.role as ClubTeamRoleKey],
        where: r.where,
        kindLabel: r.kind === 'club' ? t.rolePrefixClub : t.rolePrefixEvent,
        period: r.period,
      }))
    : liveRoles;
  const certs: DisplayCertItem[] = isSample ? SAMPLE_STUDENT_RECORD.certificates : liveCerts;

  const attendedCount = events.filter((e) => e.daysAttended > 0).length;
  const registeredCount = events.length;
  const pendingNotices = isSample ? SAMPLE_PENDING_QUESTIONS : [];
  const failed = !isSample && !!error;
  const ready = isSample || (!loading && !failed);

  async function handleExport() {
    setExportNotice(null);
    setExporting(true);
    try {
      const payload: ExportPayload = {
        isSample,
        studentName: isSample ? SAMPLE_STUDENT_RECORD.studentName : (studentName || strings.tabs.profile),
        studentId: isSample ? SAMPLE_STUDENT_RECORD.studentId : (studentId ?? ''),
        department: isSample ? SAMPLE_STUDENT_RECORD.department : null,
        batch: isSample ? SAMPLE_STUDENT_RECORD.batch : null,
        events,
        roles,
        certificates: certs,
      };
      const result = await exportActivityRecord(payload);
      if (result === 'popup_blocked') {
        setExportNotice({ tone: 'warning', text: t.exportPopupBlocked });
      } else {
        setExportNotice({ tone: 'success', text: t.exportSuccess });
      }
    } catch {
      setExportNotice({ tone: 'danger', text: t.exportError });
    } finally {
      setExporting(false);
    }
  }

  return (
    <View style={styles.section}>
      <SectionTitle>{t.title}</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        {t.subtitle}
      </ThemedText>

      {SAMPLES_ENABLED ? (
        <ChipGroup
          label={t.modeLabel}
          hideLabel
          options={MODE_OPTIONS}
          value={mode}
          onChange={(next) => {
            setExportNotice(null);
            setMode(next);
          }}
        />
      ) : null}

      {isSample ? <Notice tone="info">{t.sampleBanner}</Notice> : null}

      {!isSample && loading && !failed ? <SkeletonList rows={3} /> : null}

      {failed ? (
        <View style={styles.list}>
          <Notice tone="danger">{errorMessage(error)}</Notice>
          <Button label={strings.common.retry} variant="secondary" onPress={onRetry} />
        </View>
      ) : null}

      {pendingNotices.length > 0 ? (
        <View style={[styles.alertCard, { backgroundColor: theme.warningSoft }]}>
          <ThemedText type="smallBold" style={{ color: theme.warning }}>
            {t.pendingAlertTitle(pendingNotices.length)}
          </ThemedText>
          <ThemedText type="small" style={{ color: theme.warning }}>
            {t.pendingAlertBody(pendingNotices[0].eventTitle)}
          </ThemedText>
          <Button
            label={t.pendingAlertAction}
            variant="secondary"
            style={styles.alertBtn}
            onPress={() =>
              router.push({
                pathname: '/event/[id]/register',
                params: { id: pendingNotices[0].eventId, mode: 'pending', from: 'profile' },
              } as Href)
            }
          />
        </View>
      ) : null}

      {ready ? (
        <>
          <View style={styles.statsRow}>
            <View style={[styles.statTile, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="heading">{attendedCount}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.summaryAttended}
              </ThemedText>
            </View>
            <View style={[styles.statTile, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="heading">{registeredCount}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.summaryRegistered}
              </ThemedText>
            </View>
            <View style={[styles.statTile, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="heading">{roles.length}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.summaryRoles}
              </ThemedText>
            </View>
            <View style={[styles.statTile, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="heading">{certs.length}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.summaryCertificates}
              </ThemedText>
            </View>
          </View>

          <ChipGroup
            label={t.sectionLabel}
            hideLabel
            options={TAB_OPTIONS}
            value={tab}
            onChange={setTab}
          />

          {tab === 'events' ? (
            events.length ? (
              <View style={styles.list}>
                {events.map((item) => {
                  const meta = statusMeta(item.status);
                  return (
                    <Card key={item.id}>
                      <View style={styles.itemHeader}>
                        <ThemedText type="smallBold" style={styles.flex}>
                          {item.title}
                        </ThemedText>
                        <Tag label={meta.label} tone={meta.tone} />
                      </View>
                      {item.starts_at || item.venue ? (
                        <ThemedText type="small" themeColor="textSecondary">
                          {item.starts_at ? formatEventDate(item.starts_at) : ''}
                          {item.starts_at && item.venue ? ' · ' : ''}
                          {item.venue}
                        </ThemedText>
                      ) : null}
                      <ThemedText type="small">{t.daysAttended(item.daysAttended, item.totalDays)}</ThemedText>
                      {item.pendingHref ? (
                        <View style={styles.pendingRow}>
                          <Tag label={t.pendingChip} tone="warning" />
                          <Button
                            label={t.pendingAlertAction}
                            variant="plain"
                            onPress={() =>
                              router.push({
                                pathname: '/event/[id]/register',
                                params: { id: item.id, mode: 'pending', from: 'profile' },
                              } as Href)
                            }
                          />
                        </View>
                      ) : null}
                    </Card>
                  );
                })}
              </View>
            ) : (
              <Notice>{t.liveEmptyEvents}</Notice>
            )
          ) : null}

          {tab === 'roles' ? (
            roles.length ? (
              <View style={styles.list}>
                {roles.map((item) => (
                  <Card key={item.id}>
                    <View style={styles.itemHeader}>
                      <Tag label={item.roleLabel} tone="info" />
                      <ThemedText type="small" themeColor="textSecondary">
                        {item.period || item.kindLabel}
                      </ThemedText>
                    </View>
                    <ThemedText type="smallBold">{item.where}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {item.kindLabel}
                    </ThemedText>
                  </Card>
                ))}
              </View>
            ) : (
              <Notice>{t.liveEmptyRoles}</Notice>
            )
          ) : null}

          {tab === 'certificates' ? (
            certs.length ? (
              <View style={styles.list}>
                {certs.map((item) => (
                  <Card key={item.id}>
                    <ThemedText type="smallBold">{item.eventTitle}</ThemedText>
                    <ThemedText type="small">{t.certificateSerial(item.serial)}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {formatEventDate(item.issuedAt)} · {item.issuer}
                    </ThemedText>
                  </Card>
                ))}
              </View>
            ) : (
              <View style={styles.list}>
                <Notice>{t.liveEmptyCertificates}</Notice>
                {!isSample ? (
                  <Button
                    label={strings.certificate.myCertificates}
                    variant="secondary"
                    icon="award"
                    onPress={() => router.push('/certificates')}
                  />
                ) : null}
              </View>
            )
          ) : null}
        </>
      ) : null}

      <Button
        label={t.exportButton}
        icon="download"
        variant="secondary"
        disabled={!ready}
        loading={exporting}
        onPress={() => {
          handleExport().catch(() => {
            setExportNotice({ tone: 'danger', text: t.exportError });
            setExporting(false);
          });
        }}
      />
      {exportNotice ? <Notice tone={exportNotice.tone}>{exportNotice.text}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: Spacing.three },
  alertCard: {
    borderRadius: Radius.surface,
    padding: Spacing.three,
    gap: Spacing.two,
    borderWidth: 2,
    borderColor: Paint.ink,
  },
  alertBtn: { alignSelf: 'flex-start' },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  statTile: {
    flexBasis: '46%',
    flexGrow: 1,
    borderRadius: Radius.control,
    padding: Spacing.three,
    gap: 2,
  },
  list: { gap: Spacing.two },
  itemHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  pendingRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
});
