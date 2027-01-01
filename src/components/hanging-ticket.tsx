import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import QRCode from 'react-native-qrcode-svg';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Badge } from './badge';
import { EventDays } from './event-days';
import { Tag } from './tag';
import { ThemedText } from './themed-text';

import { Paint, Radius, Spacing, Themes } from '@/constants/theme';
import { ThemeScope, useTheme } from '@/hooks/use-theme';
import { ticketQrValue, type Ticket } from '@/lib/api/tickets';
import { formatDayRange, formatEventDate, formatEventTimeRange, lastsDays } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { strings } from '@/lib/strings';

const t = strings.tickets;
const STRING = 56;
const SWING = { damping: 3, stiffness: 26, mass: 1 };

/** A paper ticket on a string. Swings in, and can be pushed left and right. */
export function HangingTicket({ ticket }: { ticket: Ticket }) {
  const reduced = useReducedMotion();
  const { event } = ticket;
  const title = event.title ?? '';
  const days = ticket.days.length > 1 ? ticket.days : null;
  // With the day list missing, a long event still must not read as one day.
  const span = days
    ? formatDayRange(days[0].starts_at, days[days.length - 1].starts_at)
    : ticket.daysFailed && lastsDays(event.starts_at!, event.ends_at!)
      ? formatDayRange(event.starts_at!, event.ends_at!)
      : null;
  const marks = ticket.status !== 'waiting' && !ticket.daysFailed;
  const angle = useSharedValue(0);
  // The string hangs on the page, outside the paper, so it follows the look.
  const theme = useTheme();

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
        <View style={[styles.string, { backgroundColor: theme.text }]} />
        <View style={[styles.pin, { backgroundColor: theme.text }]} />
        <ThemeScope value={Themes.paper}>
          <View style={styles.paper}>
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
            <View style={styles.row}>
              <View style={styles.details}>
                {span ? (
                  <ThemedText type="smallBold">{span}</ThemedText>
                ) : (
                  <>
                    <ThemedText type="smallBold">{formatEventDate(event.starts_at!)}</ThemedText>
                    <ThemedText type="small">{formatEventTimeRange(event.starts_at!, event.ends_at!)}</ThemedText>
                  </>
                )}
                <ThemedText type="small">{event.venue}</ThemedText>
              </View>
              {/* An outline until you check in. Then it is yours. */}
              <Badge badge={badgeFor(title)} size={60} ghost={!ticket.checkedInAt} onWhite />
            </View>
            {days ? (
              <>
                <ThemedText type="smallBold">
                  {marks ? t.cameOn(days.filter((d) => d.came).length, days.length) : strings.events.days.count(days.length)}
                </ThemedText>
                <EventDays days={days} marks={marks} />
                {ticket.status === 'waiting' ? null : <ThemedText type="small">{t.oneQr}</ThemedText>}
              </>
            ) : ticket.checkedInAt && !span ? (
              <Tag label={t.checkedIn} tone="success" />
            ) : null}
            {ticket.daysFailed && ticket.status !== 'waiting' ? <ThemedText type="small">{t.daysFailed}</ThemedText> : null}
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
  string: { position: 'absolute', top: 8, height: STRING - 6, width: 4, left: 136 },
  pin: { position: 'absolute', top: 0, left: 130, width: 16, height: 16, borderRadius: 8 },
  paper: { backgroundColor: Paint.white, borderRadius: Radius.surface - 4, padding: Spacing.four, gap: Spacing.three },
  title: { fontSize: 30, lineHeight: 30 },
  qr: { alignItems: 'center' },
  waitingBox: { gap: Spacing.two, paddingVertical: Spacing.three, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  details: { flex: 1, gap: 1 },
  code: { fontSize: 11, lineHeight: 15, textAlign: 'center' },
});
