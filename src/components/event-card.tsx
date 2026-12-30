import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from './badge';
import { Motion } from './motion';
import { Tag } from './tag';
import { ThemedText } from './themed-text';
import { VerifiedBadge } from './verified-badge';

import { Paint, Radius, Spacing } from '@/constants/theme';
import type { FeedEvent } from '@/lib/api/events';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { badgeFor, panelFor } from '@/lib/design/badge';
import { strings } from '@/lib/strings';
import { t51Strings } from '@/lib/strings/t51';

const LIGHT_PANELS: string[] = [Paint.white, Paint.pink];

/** Black or white text for a panel colour. */
export const inkOnPanel = (panel: string) => (LIGHT_PANELS.includes(panel) ? Paint.ink : Paint.white);

export type EventCardMeta = {
  dayCount?: number;
  clubName?: string;
  departmentName?: string;
  guestsAllowed?: boolean;
};

// `asChild` drops function styles on web, so the rows have no pressed style.
/** An event in the feed. `featured` is the poster for whatever is next. */
export function EventCard({
  event,
  featured,
  tall,
  meta,
}: {
  event: FeedEvent;
  featured?: boolean;
  tall?: boolean;
  meta?: EventCardMeta;
}) {
  if (!event.id || !event.starts_at || !event.ends_at) return null;
  const title = event.title ?? '';
  const badge = badgeFor(title);
  const dayCount = meta?.dayCount ?? 1;
  const isMultiDay = dayCount > 1;
  const when = isMultiDay
    ? `${formatEventDate(event.starts_at)} – ${formatEventDate(event.ends_at)}`
    : `${formatEventDate(event.starts_at)}, ${formatEventTimeRange(event.starts_at, event.ends_at)}`;
  const going = strings.events.going(event.registered_count ?? 0);
  const orgLine = [meta?.clubName, meta?.departmentName].filter(Boolean).join(' · ');

  if (featured) {
    const panel = panelFor(title);
    const inkColor = inkOnPanel(panel);
    const ink = { color: inkColor };
    const pillBg = LIGHT_PANELS.includes(panel) ? 'rgba(16,16,16,0.1)' : 'rgba(255,255,255,0.2)';
    const showPosterMeta = isMultiDay || Boolean(meta?.guestsAllowed);
    return (
      <Link href={{ pathname: '/event/[id]', params: { id: event.id } }} asChild>
        <Pressable
          accessibilityRole="link"
          style={StyleSheet.flatten([styles.poster, tall && styles.posterTall, { backgroundColor: panel }])}>
          <Motion kind="spin" style={tall ? styles.bigBadgeTall : styles.bigBadge}>
            <Badge badge={badge} size={tall ? 400 : 216} />
          </Motion>
          {showPosterMeta ? (
            <View style={[styles.metaRow, tall ? styles.posterSpacerTall : styles.posterSpacer]}>
              {isMultiDay ? (
                <View style={[styles.posterPill, { backgroundColor: pillBg }]}>
                  <ThemedText type="smallBold" style={[ink, styles.pillText]}>
                    {t51Strings.filters.multiDay(dayCount)}
                  </ThemedText>
                </View>
              ) : null}
              {meta?.guestsAllowed ? (
                <View style={[styles.posterPill, { backgroundColor: pillBg }]}>
                  <ThemedText type="smallBold" style={[ink, styles.pillText]}>
                    {t51Strings.filters.guestsAllowed}
                  </ThemedText>
                </View>
              ) : null}
            </View>
          ) : null}
          <ThemedText
            type="subtitle"
            numberOfLines={3}
            style={[
              ink,
              styles.posterTitle,
              tall && styles.posterTitleTall,
              !showPosterMeta && (tall ? styles.posterSpacerTall : styles.posterSpacer),
            ]}>
            {title}
          </ThemedText>
          {orgLine ? (
            <ThemedText type="small" style={[ink, styles.medium]} numberOfLines={1}>
              {orgLine}
            </ThemedText>
          ) : null}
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
          {orgLine ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.medium} numberOfLines={1}>
              {orgLine}
            </ThemedText>
          ) : null}
          <ThemedText type="small" style={styles.medium}>
            {when}
          </ThemedText>
          <ThemedText type="small" style={styles.medium} numberOfLines={1}>
            {event.venue}, {going}
          </ThemedText>
          <View style={styles.tags}>
            {event.is_verified ? <VerifiedBadge /> : null}
            {isMultiDay ? <Tag label={t51Strings.filters.multiDay(dayCount)} /> : null}
            {meta?.guestsAllowed ? <Tag label={t51Strings.filters.guestsAllowed} tone="warning" /> : null}
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  poster: { minHeight: 270, borderRadius: Radius.surface, overflow: 'hidden', padding: 20, justifyContent: 'flex-end', gap: 2 },
  posterTall: { minHeight: 500, borderRadius: 44, padding: 34 },
  posterSpacer: { marginTop: 130 },
  posterSpacerTall: { marginTop: 200 },
  posterTitle: { maxWidth: '88%', marginBottom: Spacing.one },
  posterTitleTall: { fontSize: 64, lineHeight: 62, letterSpacing: -3, maxWidth: '92%' },
  bigBadge: { position: 'absolute', right: -58, top: -66 },
  bigBadgeTall: { position: 'absolute', right: -90, top: -120 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one, alignSelf: 'flex-start', zIndex: 1, marginBottom: Spacing.one },
  posterPill: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 13, lineHeight: 16 },
  row: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  text: { flexShrink: 1, flexGrow: 1, gap: 3 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one, alignItems: 'center' },
  medium: { fontWeight: 500 },
});
