import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Icon, type IconName } from '@/components/icon';
import { SAMPLES_ENABLED, SAMPLE_PENDING_QUESTIONS } from '@/components/sample-t51-rest-data';
import { Card, Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { Paint, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useMarkAllRead, useNotifications, useUnreadCount } from '@/lib/api/inbox';
import { formatEventDate } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';
import { t51Rest } from '@/lib/strings/t51-rest';

const t = strings.inbox;
const pt = t51Rest.inbox;
const ICONS: Record<string, IconName> = {
  registered: 'ticket',
  certificate: 'award',
  decision: 'check',
  event_changed: 'calendar',
  reminder: 'clock',
  request: 'shield',
  club_team: 'users',
};

export default function InboxScreen() {
  const theme = useTheme();
  const notifications = useNotifications();
  const unread = useUnreadCount();
  const markRead = useMarkAllRead();
  const [showSampleNotice, setShowSampleNotice] = useState(false);

  const isEmptyLive = !!notifications.data && notifications.data.length === 0;
  const pendingItem = SAMPLE_PENDING_QUESTIONS[0];

  return (
    <Screen title={t.title}>
      {unread ? (
        <Button label={t.markRead} icon="check" variant="secondary" loading={markRead.isPending} onPress={() => markRead.mutate()} />
      ) : null}
      {notifications.isPending ? <SkeletonList /> : null}
      {notifications.error ? <Notice tone="danger">{errorMessage(notifications.error)}</Notice> : null}
      {isEmptyLive ? <EmptyState title={t.empty} body={t.emptyBody} /> : null}
      {notifications.data?.map((n) => (
        <Pressable
          key={n.id}
          accessibilityRole={n.link ? 'link' : undefined}
          accessibilityLabel={`${n.read_at ? '' : `${t.unread}. `}${n.title}. ${n.body}`}
          disabled={!n.link}
          onPress={() => n.link && router.push(n.link as Href)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <View style={[styles.icon, { backgroundColor: n.read_at ? theme.backgroundElement : Paint.red }]}>
            <Icon name={ICONS[n.kind] ?? 'bell'} size={20} color={Paint.ink} />
          </View>
          <View style={styles.text}>
            <ThemedText style={{ fontWeight: n.read_at ? 500 : 700 }}>{n.title}</ThemedText>
            {n.body ? <ThemedText type="small">{n.body}</ThemedText> : null}
            <ThemedText type="small" themeColor="textSecondary">
              {formatEventDate(n.created_at)}
            </ThemedText>
            {n.critical ? <Tag label={t.important} tone="danger" /> : null}
          </View>
        </Pressable>
      ))}

      {SAMPLES_ENABLED && !notifications.isPending && pendingItem ? (
        <Button
          label={showSampleNotice ? pt.hideSampleToggle : pt.showSampleToggle}
          variant="plain"
          onPress={() => setShowSampleNotice((prev) => !prev)}
        />
      ) : null}

      {SAMPLES_ENABLED && showSampleNotice && pendingItem ? (
        <Card>
          <View style={styles.noticeTop}>
            <Tag label={pt.sampleTag} tone="warning" />
            <ThemedText type="small" themeColor="textSecondary">
              {formatEventDate(pendingItem.addedAt)}
            </ThemedText>
          </View>
          <ThemedText type="smallBold">{pt.pendingTitle}</ThemedText>
          <ThemedText type="small">{pt.pendingBody(pendingItem.eventTitle, pendingItem.questionCount)}</ThemedText>
          <Button
            label={pt.pendingAction}
            variant="secondary"
            style={styles.noticeBtn}
            onPress={() =>
              router.push({
                pathname: '/event/[id]/register',
                params: { id: pendingItem.eventId, mode: 'pending', from: 'inbox' },
              } as Href)
            }
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.three },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  pressed: { opacity: 0.7 },
  noticeTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  noticeBtn: { alignSelf: 'flex-start' },
});
