import { Link, Redirect, router } from 'expo-router';
import { use } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { OfficeApprovals } from '@/components/office/approvals';
import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { QueueCard } from '@/components/queue-card';
import { Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { OfficeLook } from '@/hooks/use-theme';
import { useMyEvents, usePortalAccess, useReviewQueue } from '@/lib/api/portal';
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

/** Staff portal for events, plus Admin tools and global Admin approval queue (ADs use /ad). */
// On the staff website this address is the approvals page of the left menu.
export default function Manage() {
  return use(OfficeLook) ? <OfficeManage /> : <ManagePortal />;
}

// Old links and back buttons lead here. For staff who approve nothing, their list of events is home.
function OfficeManage() {
  const { role, isReviewer } = usePortalAccess();
  return role && !isReviewer ? <Redirect href="/" /> : <OfficeApprovals />;
}

function ManagePortal() {
  const access = usePortalAccess();
  const myEvents = useMyEvents();
  const queue = useReviewQueue(access.isAdmin);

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
        {access.isAD ? <ListRow icon="shield" label={strings.ad.open} detail={strings.ad.detail} href="/ad" /> : null}
        {access.isAdmin ? <ListRow icon="users" label={strings.clubs.add} href="/manage/add-club" /> : null}
        {access.isAdmin ? <ListRow icon="shield" label={t.roles} href="/admin/roles" /> : null}
        {access.isSuperAdmin ? <ListRow icon="gear" label={t.superConsole} href="/super" /> : null}
      </View>

      {access.isAdmin ? (
        <>
          <SectionTitle>{t.queue}</SectionTitle>
          {queue.isPending ? <SkeletonList rows={2} /> : null}
          {queue.error ? <Notice tone="danger">{errorMessage(queue.error)}</Notice> : null}
          {queue.data && !queue.data.length ? <Notice>{t.queueEmpty}</Notice> : null}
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
  event: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: 3 },
});
