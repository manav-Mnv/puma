import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from './themed-text';
import { VerifiedBadge } from './verified-badge';
import { WeavePattern } from './weave-pattern';

import { Radius, Spacing } from '@/constants/theme';
import type { FeedEvent } from '@/lib/api/events';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { strings } from '@/lib/strings';

// `asChild` drops function styles on web, so the row has no pressed style.
/** An event in the feed. `featured` is the large version for whatever is next. */
export function EventCard({ event, featured }: { event: FeedEvent; featured?: boolean }) {
  if (!event.id || !event.starts_at || !event.ends_at) return null;

  return (
    <Link href={{ pathname: '/event/[id]', params: { id: event.id } }} asChild>
      <Pressable accessibilityRole="link" style={featured ? styles.featured : styles.row}>
        <WeavePattern
          seed={event.id}
          cols={featured ? 48 : 16}
          rows={16}
          style={featured ? styles.featuredCover : styles.cover}
        />
        <View style={styles.text}>
          <ThemedText type="smallBold" themeColor="link">
            {formatEventDate(event.starts_at)}, {formatEventTimeRange(event.starts_at, event.ends_at)}
          </ThemedText>
          <ThemedText type={featured ? 'subtitle' : 'heading'} numberOfLines={featured ? 3 : 2}>
            {event.title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {event.venue}
          </ThemedText>
          <View style={styles.meta}>
            {event.is_verified ? <VerifiedBadge /> : null}
            <ThemedText type="small" themeColor="textSecondary">
              {strings.events.going(event.registered_count ?? 0)}
            </ThemedText>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  featured: { gap: Spacing.three },
  featuredCover: { width: '100%', aspectRatio: 2.4, borderRadius: Radius.surface },
  row: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  cover: { width: 104, height: 104, borderRadius: Radius.control },
  text: { flexShrink: 1, flexGrow: 1, gap: 3 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: 3 },
});
