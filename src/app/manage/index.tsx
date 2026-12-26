import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { Card, Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useDecide, useMyEvents, usePortalAccess, useReviewQueue, type QueueItem } from '@/lib/api/portal';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.portal;
const STATUS_TONE: Record<string, 'info' | 'success' | 'warning' | 'danger'> = {
  published: 'success',
  pending: 'warning',
  rejected: 'danger',
  cancelled: 'danger',
};

function QueueCard({ item }: { item: QueueItem }) {
  const decide = useDecide();
  const [remarks, setRemarks] = useState('');

  return (
    <Card>
      <View style={styles.tags}>
        <Tag label={item.kind === 'club' ? t.kindClub : t.kindEvent} />
        {item.overdue ? <Tag label={t.overdue} tone="warning" /> : null}
      </View>
      <ThemedText type="heading">{item.title}</ThemedText>
      <ThemedText type="small">{item.department ?? t.noDepartment}</ThemedText>
      {item.requester_name ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t.from(item.requester_name)}
        </ThemedText>
      ) : null}
      {item.detail ? <ThemedText type="small">{item.detail}</ThemedText> : null}
      <TextField label={t.remarks} value={remarks} onChangeText={setRemarks} />
      {decide.error ? <Notice tone="danger">{errorMessage(decide.error)}</Notice> : null}
      <View style={styles.row}>
        <Button
          label={t.approve}
          style={styles.flex}
          loading={decide.isPending && decide.variables?.approve}
          onPress={() => decide.mutate({ kind: item.kind, id: item.id, approve: true, remarks })}
        />
        <Button
          label={t.reject}
          variant="danger"
          style={styles.flex}
          disabled={!remarks.trim()}
          loading={decide.isPending && decide.variables?.approve === false}
          onPress={() => decide.mutate({ kind: item.kind, id: item.id, approve: false, remarks })}
        />
      </View>
    </Card>
  );
}

/** One portal for every non-student role; each section appears only for roles that use it. */
export default function ManagePortal() {
  const access = usePortalAccess();
  const myEvents = useMyEvents();
  const queue = useReviewQueue(access.isReviewer);

  if (!access.isStaff) {
    return (
      <Screen title={t.title}>
        <Notice>{t.staffOnly}</Notice>
      </Screen>
    );
  }

  return (
    <Screen title={t.title}>
      <ThemedText themeColor="textSecondary">
        {t.subtitle(strings.admin.roles[access.role as keyof typeof strings.admin.roles] ?? '')}
      </ThemedText>
      <Button label={t.createEvent} icon="plus" onPress={() => router.push('/create')} />
      <View>
        {access.isClubLead || access.isReviewer ? (
          <ListRow icon="users" label={strings.clubs.open} href="/clubs" />
        ) : null}
        {access.isAdmin ? <ListRow icon="shield" label={t.roles} href="/admin/roles" /> : null}
        {access.isSuperAdmin ? <ListRow icon="gear" label={t.superConsole} href="/super" /> : null}
      </View>

      {access.isReviewer ? (
        <>
          <SectionTitle>{t.queue}</SectionTitle>
          {queue.isPending ? <SkeletonList rows={2} /> : null}
          {queue.error ? <Notice tone="danger">{errorMessage(queue.error)}</Notice> : null}
          {access.needsDepartment ? (
            <Notice tone="warning">{t.approverNoDepartment}</Notice>
          ) : queue.data && !queue.data.length ? (
            <Notice>{t.queueEmpty}</Notice>
          ) : null}
          {queue.data?.map((item) => <QueueCard key={`${item.kind}-${item.id}`} item={item} />)}
        </>
      ) : null}

      <SectionTitle>{t.myEvents}</SectionTitle>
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: Spacing.two },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  event: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: 3 },
});
