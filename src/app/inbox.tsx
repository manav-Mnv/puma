import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Icon, type IconName } from '@/components/icon';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { Paint, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useMarkAllRead, useNotifications, useUnreadCount } from '@/lib/api/inbox';
import { formatEventDate } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.inbox;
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

  return (
    <Screen title={t.title}>
      {unread ? (
        <Button label={t.markRead} icon="check" variant="secondary" loading={markRead.isPending} onPress={() => markRead.mutate()} />
      ) : null}
      {notifications.isPending ? <SkeletonList /> : null}
      {notifications.error ? <Notice tone="danger">{errorMessage(notifications.error)}</Notice> : null}
      {notifications.data && !notifications.data.length ? <EmptyState title={t.empty} body={t.emptyBody} /> : null}
      {notifications.data?.map((n) => (
        <Pressable
          key={n.id}
          accessibilityRole={n.link ? 'link' : undefined}
          accessibilityLabel={`${n.read_at ? '' : `${t.unread}. `}${n.title}. ${n.body}`}
          disabled={!n.link}
          onPress={() => n.link && router.push(n.link as Href)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <View style={[styles.icon, { backgroundColor: n.read_at ? theme.backgroundElement : Paint.red }]}>
            <Icon name={ICONS[n.kind] ?? 'bell'} size={20} color={n.read_at ? theme.text : Paint.ink} />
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.three },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  pressed: { opacity: 0.7 },
});
