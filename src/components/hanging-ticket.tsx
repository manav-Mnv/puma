import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import QRCode from 'react-native-qrcode-svg';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Badge } from './badge';
import { Icon } from './icon';
import type { DayAttendanceTick } from './sample-t51-data';
import { Tag } from './tag';
import { ThemedText } from './themed-text';

import { Paint, Radius, Spacing, Themes } from '@/constants/theme';
import { ThemeScope, useTheme } from '@/hooks/use-theme';
import { ticketQrValue, type Ticket } from '@/lib/api/tickets';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { strings } from '@/lib/strings';
import { t51Strings } from '@/lib/strings/t51';

const t = strings.tickets;
const pt = t51Strings.passes;
const STRING = 56;
const SWING = { damping: 3, stiffness: 26, mass: 1 };

function DayAttendanceStrip({ dayTicks }: { dayTicks: DayAttendanceTick[] }) {
  const theme = useTheme();
  const attendedCount = dayTicks.filter((d) => Boolean(d.checkedInAt)).length;
  return (
    <View style={[styles.stripBox, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.stripHeader}>
        <ThemedText type="smallBold" style={styles.stripTitle}>
          {pt.oneQrAllDays}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.stripMeta}>
          {pt.daysSummary(attendedCount, dayTicks.length)}
        </ThemedText>
      </View>
      <View style={styles.dayRow} accessibilityLabel={pt.attendanceStrip}>
        {dayTicks.map((day) => {
          const ticked = Boolean(day.checkedInAt);
          return (
            <View
              key={day.dayNumber}
              accessible
              accessibilityLabel={ticked ? pt.dayTicked(day.label) : pt.dayPending(day.label)}
              style={[
                styles.dayChip,
                {
                  backgroundColor: ticked ? theme.successSoft : Paint.white,
                  borderColor: ticked ? theme.success : theme.border,
                },
              ]}>
              <ThemedText
                type="smallBold"
                style={{ fontSize: 13, lineHeight: 16, color: ticked ? theme.success : theme.text }}>
                {day.label}
              </ThemedText>
              {ticked ? <Icon name="check" size={14} color={theme.success} strokeWidth={3} /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** A paper ticket on a string. Swings in, and can be pushed left and right. */
export function HangingTicket({
  ticket,
  dayTicks,
  isSample,
}: {
  ticket: Ticket;
  dayTicks?: DayAttendanceTick[];
  isSample?: boolean;
}) {
  const reduced = useReducedMotion();
  const { event } = ticket;
  const title = event.title ?? '';
  const angle = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    angle.set(withSequence(withTiming(12, { duration: 0 }), withSpring(0, SWING)));
  }, [ticket.registrationId, reduced, angle]);

  const push = Gesture.Pan()
    // Sideways swings the ticket; up and down still scrolls the page.
    .activeOffsetX([-8, 8])
    .failOffsetY([-14, 14])
    .onUpdate((e) => angle.set(Math.max(-24, Math.min(24, -e.translationX / 7))))
    .onFinalize(() => angle.set(withSpring(0, SWING)));
  const swing = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));

  return (
    <GestureDetector gesture={push} touchAction="pan-y">
      <Animated.View style={[styles.hang, reduced ? null : swing]}>
        <View style={styles.string} />
        <View style={styles.pin} />
        <ThemeScope value={Themes.paper}>
          <View style={styles.paper}>
            {isSample ? <Tag label={pt.sampleBadge} tone="warning" /> : null}
            <ThemedText type="subtitle" style={styles.title}>
              {title}
            </ThemedText>
            {ticket.status === 'waiting' ? (
              <View style={styles.waitingBox}>
                <Tag label={t.waiting} tone="warning" />
                <ThemedText type="small">{t.waitingNote}</ThemedText>
              </View>
            ) : (
              <View style={styles.qr} accessible accessibilityLabel={t.qrLabel(title)}>
                <QRCode value={ticketQrValue(ticket.ticketCode)} size={228} backgroundColor={Paint.white} color="#000000" />
              </View>
            )}
            {ticket.status !== 'waiting' && dayTicks && dayTicks.length > 0 ? (
              <DayAttendanceStrip dayTicks={dayTicks} />
            ) : null}
            <View style={styles.row}>
              <View style={styles.details}>
                <ThemedText type="smallBold">{formatEventDate(event.starts_at!)}</ThemedText>
                <ThemedText type="small">{formatEventTimeRange(event.starts_at!, event.ends_at!)}</ThemedText>
                <ThemedText type="small">{event.venue}</ThemedText>
              </View>
              {/* An outline until you check in. Then it is yours. */}
              <Badge badge={badgeFor(title)} size={60} ghost={!ticket.checkedInAt} onWhite />
            </View>
            {ticket.checkedInAt ? <Tag label={t.checkedIn} tone="success" /> : null}
            {/* Fallback when the organizer's camera can't scan: they type this code. */}
            {ticket.status === 'waiting' ? null : (
              <ThemedText type="code" selectable accessibilityLabel={t.codeLabel} testID="ticket-code" style={styles.code}>
                {ticket.ticketCode}
              </ThemedText>
            )}
          </View>
        </ThemeScope>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  hang: { alignSelf: 'center', width: 276, paddingTop: STRING, transformOrigin: '50% 8px' },
  string: { position: 'absolute', top: 8, height: STRING - 6, width: 4, left: 136, backgroundColor: Paint.ink },
  pin: { position: 'absolute', top: 0, left: 130, width: 16, height: 16, borderRadius: 8, backgroundColor: Paint.ink },
  paper: { backgroundColor: Paint.white, borderRadius: Radius.surface - 4, padding: Spacing.four, gap: Spacing.three },
  title: { fontSize: 30, lineHeight: 30 },
  qr: { alignItems: 'center' },
  waitingBox: { gap: Spacing.two, paddingVertical: Spacing.three, alignItems: 'flex-start' },
  stripBox: { borderRadius: Radius.control - 4, padding: Spacing.two, gap: Spacing.two },
  stripHeader: { gap: 2 },
  stripTitle: { fontSize: 13, lineHeight: 17 },
  stripMeta: { fontSize: 12, lineHeight: 16 },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  dayChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  details: { flex: 1, gap: 1 },
  code: { fontSize: 11, lineHeight: 15, textAlign: 'center' },
});
