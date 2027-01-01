import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from './badge';
import { Motion } from './motion';
import { ThemedText } from './themed-text';
import { VerifiedBadge } from './verified-badge';

import { Paint, Radius, Spacing } from '@/constants/theme';
import type { FeedEvent } from '@/lib/api/events';
import type { DayCounts } from '@/lib/api/explore';
import { formatDayRange, formatEventDate, formatEventTimeRange, lastsDays } from '@/lib/datetime';
import { badgeFor, panelFor } from '@/lib/design/badge';
import { strings } from '@/lib/strings';

const LIGHT_PANELS: string[] = [Paint.white, Paint.pink];

/** Black or white text for a panel colour. */
export const inkOnPanel = (panel: string) => (LIGHT_PANELS.includes(panel) ? Paint.ink : Paint.white);

// `asChild` drops function styles on web, so the rows have no pressed style.
/** An event in the feed. `featured` is the poster for whatever is next. */
export function EventCard({ event, featured, tall, days }: {
  event: FeedEvent;
  featured?: boolean;
  tall?: boolean;
  /** Only for an event with more than one day. */
  days?: DayCounts[string];
}) {
  if (!event.id || !event.starts_at || !event.ends_at) return null;
  const title = event.title ?? '';
  const badge = badgeFor(title);
  const when = days
    ? `${formatDayRange(event.starts_at, days.lastStartsAt)} · ${strings.events.days.count(days.count)}`
    : // With the day counts missing, a long event still must not read as one day.
      lastsDays(event.starts_at, event.ends_at)
      ? formatDayRange(event.starts_at, event.ends_at)
      : `${formatEventDate(event.starts_at)}, ${formatEventTimeRange(event.starts_at, event.ends_at)}`;
  const going = strings.events.going(event.registered_count ?? 0);

  if (featured) {
    const panel = panelFor(title);
    const ink = { color: inkOnPanel(panel) };
    return (
      <Link href={{ pathname: '/event/[id]', params: { id: event.id } }} asChild>
        <Pressable
          accessibilityRole="link"
          style={StyleSheet.flatten([styles.poster, tall && styles.posterTall, { backgroundColor: panel }])}>
          <Motion kind="spin" style={tall ? styles.bigBadgeTall : styles.bigBadge}>
            <Badge badge={badge} size={tall ? 400 : 216} />
          </Motion>
          <ThemedText type="subtitle" numberOfLines={3} style={[ink, styles.posterTitle, tall && styles.posterTitleTall]}>
            {title}
          </ThemedText>
          <ThemedText type="small" style={[ink, styles.medium]}>
            {when}
          </ThemedText>
          <ThemedText type="small" style={[ink, styles.medium]} numberOfLines={1}>
            {event.venue}, {going}
          </ThemedText>
        </Pressable>
      </Link>
    );
  }

  return (
    <Link href={{ pathname: '/event/[id]', params: { id: event.id } }} asChild>
      <Pressable accessibilityRole="link" style={styles.row}>
        <Badge badge={badge} size={78} />
        <View style={styles.text}>
          <ThemedText type="heading" numberOfLines={2}>
            {title}
          </ThemedText>
          <ThemedText type="small" style={styles.medium}>
            {when}
          </ThemedText>
          <ThemedText type="small" style={styles.medium} numberOfLines={1}>
            {event.venue}, {going}
          </ThemedText>
          {event.is_verified ? <VerifiedBadge /> : null}
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  poster: { minHeight: 270, borderRadius: Radius.surface, overflow: 'hidden', padding: 20, justifyContent: 'flex-end', gap: 2 },
  posterTall: { minHeight: 500, borderRadius: 44, padding: 34 },
  posterTitle: { maxWidth: '88%', marginBottom: Spacing.one, marginTop: 130 },
  posterTitleTall: { fontSize: 64, lineHeight: 62, letterSpacing: -3, maxWidth: '92%', marginTop: 200 },
  bigBadge: { position: 'absolute', right: -58, top: -66 },
  bigBadgeTall: { position: 'absolute', right: -90, top: -120 },
  row: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  text: { flexShrink: 1, flexGrow: 1, gap: 3 },
  medium: { fontWeight: 500 },
});
