import { Link, router } from 'expo-router';
import { use } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { OfficeApprovals } from '@/components/office/approvals';
import { ListRow } from '@/components/list-row';
import { QueueCard } from '@/components/queue-card';
import { Card, Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { OfficeLook } from '@/hooks/use-theme';
import { useDepartments } from '@/lib/api/admin';
import { useClubs, useDepartmentEvents, usePortalAccess, useReviewQueue } from '@/lib/api/portal';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.ad;

const EVENT_TONE: Record<string, 'info' | 'success' | 'warning' | 'danger'> = {
  published: 'success',
  pending: 'warning',
  rejected: 'danger',
  cancelled: 'danger',
};

const CLUB_TONE: Record<string, 'info' | 'success' | 'warning' | 'danger'> = {
  approved: 'success',
  pending: 'warning',
  rejected: 'danger',
  archived: 'danger',
};

// On the staff website this address is the approvals page of the left menu.
export default function Ad() {
  return use(OfficeLook) ? <OfficeApprovals /> : <AdScreen />;
}

/** AD / HOD portal (/ad): approvals, clubs and events for the AD's scopes. */
function AdScreen() {
  const access = usePortalAccess();
  const departmentIds = access.departmentIds ?? (access.departmentId != null ? [access.departmentId] : []);
  const instituteIds = access.instituteIds ?? [];
  const enabled = access.isAD && !access.needsDepartment && !access.scopeError;
  const departments = useDepartments();
  const queue = useReviewQueue(enabled);
  const clubs = useClubs();
  const events = useDepartmentEvents(
    access.isAD && !access.scopeError ? departmentIds : null,
    access.isAD && !access.scopeError ? instituteIds : [],
  );

  if (!access.isAD) {
    return (
      <Screen title={t.title} backTo="/">
        <Notice>{t.noEntry}</Notice>
      </Screen>
    );
  }

  const departmentNames = departmentIds
    .map((id) => departments.data?.find((d) => d.id === id)?.label)
    .filter((label): label is string => Boolean(label));
  const departmentName = departmentNames.length ? departmentNames.join(', ') : undefined;
  const departmentClubs = (clubs.data ?? []).filter(
    (c) =>
      (c.department_id != null && departmentIds.includes(c.department_id)) ||
      (c.institute_id != null && instituteIds.includes(c.institute_id)),
  );

  return (
    <Screen title={t.title}>
      {departmentName ? <ThemedText themeColor="textSecondary">{t.department(departmentName)}</ThemedText> : null}

      {access.scopeError ? (
        <>
          <Notice tone="danger">{errorMessage(access.scopeError)}</Notice>
          <Button label={strings.common.retry} variant="secondary" onPress={() => void access.refetchScopes?.()} />
        </>
      ) : access.needsDepartment ? (
        <Notice tone="warning">{strings.portal.approverNoDepartment}</Notice>
      ) : (
        <>
          <SectionTitle>{t.waiting}</SectionTitle>
          {queue.isPending ? <SkeletonList rows={2} /> : null}
          {queue.error ? (
            <>
              <Notice tone="danger">{errorMessage(queue.error)}</Notice>
              <Button label={strings.common.retry} variant="secondary" onPress={() => queue.refetch()} />
            </>
          ) : null}
          {queue.data && !queue.data.length ? <Notice>{t.waitingEmpty}</Notice> : null}
          {queue.data?.map((item) => <QueueCard key={`${item.kind}-${item.id}`} item={item} />)}

          <SectionTitle>{t.clubs}</SectionTitle>
          <Button label={strings.clubs.add} icon="plus" onPress={() => router.push('/manage/add-club')} />
          {clubs.isPending ? <SkeletonList rows={2} /> : null}
          {clubs.error ? (
            <>
              <Notice tone="danger">{errorMessage(clubs.error)}</Notice>
              <Button label={strings.common.retry} variant="secondary" onPress={() => clubs.refetch()} />
            </>
          ) : null}
          {clubs.data && !departmentClubs.length ? <Notice>{t.clubsEmpty}</Notice> : null}
          {departmentClubs.map((club) =>
            club.status === 'approved' ? (
              <ListRow
                key={club.id}
                icon="users"
                label={club.name}
                detail={club.description || undefined}
                href={{ pathname: '/club/[id]', params: { id: club.id } }}
              />
            ) : (
              <Card key={club.id}>
                <Tag label={t.clubStatus[club.status] ?? club.status} tone={CLUB_TONE[club.status]} />
                <ThemedText type="heading">{club.name}</ThemedText>
                {club.description ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {club.description}
                  </ThemedText>
                ) : null}
              </Card>
            )
          )}

          <SectionTitle>{t.events}</SectionTitle>
          {events.isPending ? <SkeletonList cover /> : null}
          {events.error ? (
            <>
              <Notice tone="danger">{errorMessage(events.error)}</Notice>
              <Button label={strings.common.retry} variant="secondary" onPress={() => events.refetch()} />
            </>
          ) : null}
          {events.data && !events.data.length ? <Notice>{t.eventsEmpty}</Notice> : null}
          {events.data?.map((e) => (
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
                  <Tag label={strings.portal.status[e.status ?? ''] ?? e.status ?? ''} tone={EVENT_TONE[e.status ?? '']} />
                </View>
              </Pressable>
            </Link>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  event: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: 3 },
});
