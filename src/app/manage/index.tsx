import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { ListRow } from '@/components/list-row';
import { QueueCard } from '@/components/queue-card';
import {
  SAMPLE_APPROVAL_QUEUE,
  SAMPLE_MANAGED_EVENTS,
  SAMPLE_ROLE_PRESETS,
  type SampleQueueItem,
  type SampleRolePresetId,
} from '@/components/sample-t50-data';
import { Card, Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWide } from '@/hooks/use-wide';
import { useMyEvents, usePortalAccess, useReviewQueue } from '@/lib/api/portal';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';
import { t50 } from '@/lib/strings/t50';

const t = strings.portal;
const T = t50.manage;

const STATUS_TONE: Record<string, 'info' | 'success' | 'warning' | 'danger'> = {
  draft: 'info',
  published: 'success',
  pending: 'warning',
  returned: 'danger',
  rejected: 'danger',
  completed: 'success',
  cancelled: 'danger',
};

function defaultPresetForRole(role: string | undefined): SampleRolePresetId {
  if (role === 'ad') return 'department_admin';
  if (role === 'admin') return 'institute_admin';
  if (role === 'super_admin') return 'super_admin';
  if (role === 'club_lead') return 'club_admin';
  return 'event_admin';
}

function SampleQueueCard({
  item,
  onApprove,
  onReturn,
}: {
  item: SampleQueueItem;
  onApprove: (id: string) => void;
  onReturn: (id: string, comment: string) => void;
}) {
  const [comment, setComment] = useState('');
  const theme = useTheme();

  return (
    <Card>
      <View style={styles.tagRow}>
        <Tag label={item.kind === 'club' ? t.kindClub : t.kindEvent} />
        <Tag label={T.sampleQueue.scopeBadge(item.scope)} />
        {item.waitingLong ? <Tag label={T.sampleQueue.waitingBadge} tone="warning" /> : null}
      </View>
      <ThemedText type="heading">{item.title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {T.sampleQueue.submittedBy(item.requesterName, item.submittedAt)}
      </ThemedText>
      <ThemedText type="small">{item.summary}</ThemedText>

      {item.status === 'approved' ? (
        <Notice tone="success">{T.sampleQueue.approvedDone}</Notice>
      ) : item.status === 'returned' ? (
        <Notice tone="danger">{T.sampleQueue.returnedDone(item.remarks ?? '')}</Notice>
      ) : (
        <View style={[styles.reviewBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TextField
            label={T.sampleQueue.commentLabel}
            placeholder={T.sampleQueue.commentPlaceholder}
            value={comment}
            onChangeText={setComment}
          />
          <View style={styles.actionRow}>
            <Button
              label={T.sampleQueue.approveAction}
              style={styles.flexMin}
              onPress={() => {
                onApprove(item.id);
                setComment('');
              }}
            />
            <Button
              label={T.sampleQueue.returnAction}
              variant="danger"
              style={styles.flexMin}
              disabled={!comment.trim()}
              onPress={() => {
                onReturn(item.id, comment.trim());
                setComment('');
              }}
            />
          </View>
        </View>
      )}
    </Card>
  );
}

/** Staff portal for events, drafts/set-up (T50), Admin tools, and approval queues (ADs use /ad). */
export default function ManagePortal() {
  const access = usePortalAccess();
  const wide = useWide();
  const theme = useTheme();
  const myEvents = useMyEvents();
  const queue = useReviewQueue(access.isAdmin);

  const [selectedPresetId, setSelectedPresetId] = useState<SampleRolePresetId | null>(null);
  const [sampleQueue, setSampleQueue] = useState<SampleQueueItem[]>(() =>
    SAMPLE_APPROVAL_QUEUE.map((item) => ({ ...item }))
  );

  if (!access.isStaff) {
    return (
      <Screen title={t.title}>
        <Notice>{t.staffOnly}</Notice>
      </Screen>
    );
  }

  const activePresetId = selectedPresetId ?? defaultPresetForRole(access.role);
  const preset = SAMPLE_ROLE_PRESETS.find((p) => p.id === activePresetId) ?? SAMPLE_ROLE_PRESETS[0];
  const showWebFirstNotice = !wide || Platform.OS !== 'web';

  const scopedSampleQueue = sampleQueue.filter((item) => {
    if (preset.queueScopeFilter === 'none') return false;
    if (preset.queueScopeFilter === 'all') return true;
    return item.scopeType === preset.queueScopeFilter;
  });

  const roleText = strings.admin.roles[access.role as keyof typeof strings.admin.roles] ?? '';

  const leftColumn = (
    <View style={styles.colGap}>
      <Card>
        <ThemedText type="heading">{T.scopeHeader}</ThemedText>
        <ThemedText themeColor="textSecondary">{t.subtitle(roleText)}</ThemedText>
        <View style={styles.tagRow}>
          <Tag label={preset.roleTag} tone="info" />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {T.scopeSummary(preset.scopeLabel, preset.approverTarget)}
        </ThemedText>
        <ChipGroup
          label={T.previewLabel}
          options={SAMPLE_ROLE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
          value={activePresetId}
          onChange={setSelectedPresetId}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {T.previewHint}
        </ThemedText>
      </Card>

      <Card>
        <View style={styles.actionRow}>
          <Button
            label={T.actionBar.createDraft}
            icon="plus"
            style={styles.flexMin}
            onPress={() => router.push({ pathname: '/manage/setup', params: { role: activePresetId } })}
          />
          <Button
            label={T.actionBar.copyPast}
            icon="edit"
            variant="secondary"
            style={styles.flexMin}
            onPress={() =>
              router.push({
                pathname: '/manage/setup',
                params: { copy: 'sample-past-hackathon', role: activePresetId },
              })
            }
          />
        </View>
        <Button label={t.createEvent} icon="plus" variant="secondary" onPress={() => router.push('/create')} />

        <View style={styles.linksWrap}>
          {access.isAD ? <ListRow icon="shield" label={strings.ad.open} detail={strings.ad.detail} href="/ad" /> : null}
          {access.isAdmin ? (
            <ListRow icon="users" label={strings.clubs.add} detail={T.actionBar.addClubDetail} href="/manage/add-club" />
          ) : null}
          {access.isAdmin ? (
            <ListRow icon="shield" label={t.roles} detail={T.actionBar.rolesDetail} href="/admin/roles" />
          ) : null}
          {access.isSuperAdmin ? (
            <ListRow icon="gear" label={t.superConsole} detail={T.actionBar.superDetail} href="/super" />
          ) : null}
          {access.isSuperAdmin ? (
            <ListRow
              icon="clock"
              label={T.actionBar.changeLog}
              detail={T.actionBar.changeLogDetail}
              href="/admin/log"
            />
          ) : null}
        </View>
      </Card>
    </View>
  );

  const rightColumn = (
    <View style={styles.colGap}>
      {access.isAdmin ? (
        <>
          <SectionTitle>{t.queue}</SectionTitle>
          {queue.isPending ? <SkeletonList rows={2} /> : null}
          {queue.error ? <Notice tone="danger">{errorMessage(queue.error)}</Notice> : null}
          {queue.data && !queue.data.length ? <Notice>{t.queueEmpty}</Notice> : null}
          {queue.data?.map((item) => <QueueCard key={`${item.kind}-${item.id}`} item={item} />)}
        </>
      ) : null}

      {preset.canReviewQueue ? (
        <>
          <SectionTitle>{T.sampleQueue.title}</SectionTitle>
          <ThemedText type="small" themeColor="textSecondary">
            {T.sampleQueue.subtitle}
          </ThemedText>
          {scopedSampleQueue.length === 0 ? <Notice>{T.sampleQueue.empty}</Notice> : null}
          {scopedSampleQueue.map((item) => (
            <SampleQueueCard
              key={item.id}
              item={item}
              onApprove={(id) =>
                setSampleQueue((prev) => prev.map((q) => (q.id === id ? { ...q, status: 'approved', remarks: '' } : q)))
              }
              onReturn={(id, comment) =>
                setSampleQueue((prev) =>
                  prev.map((q) => (q.id === id ? { ...q, status: 'returned', remarks: comment } : q))
                )
              }
            />
          ))}
          {sampleQueue.some((q) => q.status !== 'pending') ? (
            <Button
              label={T.sampleQueue.resetSample}
              variant="secondary"
              onPress={() => setSampleQueue(SAMPLE_APPROVAL_QUEUE.map((item) => ({ ...item })))}
            />
          ) : null}
        </>
      ) : null}

      <SectionTitle>{T.draftsAndEvents.title}</SectionTitle>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {t.myEvents}
      </ThemedText>
      {myEvents.isPending ? <SkeletonList cover /> : null}
      {myEvents.error ? <Notice tone="danger">{errorMessage(myEvents.error)}</Notice> : null}
      {myEvents.data && !myEvents.data.length ? <Notice>{t.noEvents}</Notice> : null}
      {myEvents.data?.map((e) => (
        <Link key={e.id} href={{ pathname: '/event/[id]', params: { id: e.id! } }} asChild>
          <Pressable accessibilityRole="link" style={styles.event}>
            <Badge badge={badgeFor(e.title ?? '')} size={72} />
            <View style={styles.text}>
              <ThemedText type="heading" numberOfLines={2}>
                {e.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {e.starts_at ? formatEventDate(e.starts_at) : ''}
              </ThemedText>
              <Tag label={t.status[e.status ?? ''] ?? e.status ?? ''} tone={STATUS_TONE[e.status ?? '']} />
              {e.status === 'rejected' && e.remarks ? <ThemedText type="small">{e.remarks}</ThemedText> : null}
            </View>
          </Pressable>
        </Link>
      ))}

      <ThemedText type="smallBold" themeColor="textSecondary">
        {T.draftsAndEvents.sampleLabel}
      </ThemedText>
      {SAMPLE_MANAGED_EVENTS.map((item) => (
        <View key={item.id} style={[styles.sampleEventCard, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.event}>
            <Badge badge={badgeFor(item.title)} size={68} />
            <View style={styles.text}>
              <ThemedText type="heading" numberOfLines={2}>
                {item.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {item.hostName} · {item.venue}
              </ThemedText>
              <View style={styles.tagRow}>
                <Tag label={T.draftsAndEvents.statuses[item.status] ?? item.status} tone={STATUS_TONE[item.status]} />
                <Tag label={T.draftsAndEvents.daysCount(item.days.length)} />
                {item.guestsAllowed ? <Tag label={T.draftsAndEvents.guestsAllowed} /> : null}
              </View>
            </View>
          </View>
          {item.status === 'returned' && item.remarks ? (
            <Notice tone="danger">{T.draftsAndEvents.returnedRemarks(item.remarks)}</Notice>
          ) : null}
          <View style={styles.actionRow}>
            {item.status !== 'completed' ? (
              <Button
                label={T.draftsAndEvents.continueSetup}
                accessibilityLabel={T.draftsAndEvents.continueSetupFor(item.title)}
                variant="secondary"
                style={styles.flexMin}
                onPress={() =>
                  router.push({
                    pathname: '/manage/setup',
                    params: { draft: item.id, role: activePresetId },
                  })
                }
              />
            ) : null}
            <Button
              label={T.draftsAndEvents.copyAction}
              accessibilityLabel={T.draftsAndEvents.copyFor(item.title)}
              variant="secondary"
              style={styles.flexMin}
              onPress={() =>
                router.push({
                  pathname: '/manage/setup',
                  params: { copy: item.id, role: activePresetId },
                })
              }
            />
          </View>
        </View>
      ))}
    </View>
  );

  return (
    <Screen title={t.title} width={wide ? MaxContentWidth : ReadingWidth}>
      {showWebFirstNotice ? (
        <Notice tone="warning">
          {T.webFirstNotice} {T.webFirstDetail}
        </Notice>
      ) : null}

      {wide ? (
        <View style={styles.wideColumns}>
          <View style={styles.leftColumn}>{leftColumn}</View>
          <View style={styles.rightColumn}>{rightColumn}</View>
        </View>
      ) : (
        <View style={styles.colGap}>
          {leftColumn}
          {rightColumn}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wideColumns: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.four },
  leftColumn: { flex: 1, minWidth: 320 },
  rightColumn: { flex: 1.35, minWidth: 360 },
  colGap: { gap: Spacing.three },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  flexMin: { flex: 1, minWidth: 140 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  linksWrap: { marginTop: Spacing.one },
  reviewBox: {
    padding: Spacing.three,
    borderRadius: Radius.control,
    borderWidth: 1,
    gap: Spacing.two,
  },
  sampleEventCard: {
    padding: Spacing.three,
    borderRadius: Radius.surface,
    gap: Spacing.two,
  },
  event: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: 3 },
});
