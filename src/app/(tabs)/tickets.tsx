import { router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Tilt } from '@/components/tilt';
import { WeavePattern } from '@/components/weave-pattern';
import { BottomTabInset, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ticketQrValue, useMyTickets, type Ticket } from '@/lib/api/tickets';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.tickets;

function TicketCard({ ticket }: { ticket: Ticket }) {
  const theme = useTheme();
  const { event } = ticket;
  return (
    <Tilt>
      <ThemedView type="backgroundElement" style={styles.ticket}>
        <WeavePattern seed={event.id!} cols={48} rows={16} style={styles.cloth} />
        <View style={styles.details}>
          <ThemedText type="heading">{event.title}</ThemedText>
          <ThemedText type="smallBold">
            {formatEventDate(event.starts_at!)}, {formatEventTimeRange(event.starts_at!, event.ends_at!)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {event.venue}
          </ThemedText>
          {ticket.checkedInAt ? <Tag label={t.checkedIn} tone="success" /> : null}
        </View>
        <View style={styles.tear}>
          <View style={[styles.notch, styles.notchLeft, { backgroundColor: theme.background }]} />
          <View style={[styles.perforation, { borderColor: theme.border }]} />
          <View style={[styles.notch, styles.notchRight, { backgroundColor: theme.background }]} />
        </View>
        <View style={styles.entry}>
          {/* White quiet zone so scanners read it in dark mode too. */}
          <View style={styles.qr} accessible accessibilityLabel={t.qrLabel(event.title ?? '')}>
            <QRCode value={ticketQrValue(ticket.ticketCode)} size={208} backgroundColor="#FFFFFF" color="#000000" />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t.showAtEntry}
          </ThemedText>
          {/* Fallback when the organizer's camera can't scan: they type this code. */}
          <ThemedText type="code" selectable accessibilityLabel={t.codeLabel} testID="ticket-code" style={styles.code}>
            {ticket.ticketCode}
          </ThemedText>
        </View>
      </ThemedView>
    </Tilt>
  );
}

export default function TicketsScreen() {
  const tickets = useMyTickets();
  const list = tickets.data?.tickets;

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={tickets.isRefetching} onRefresh={() => tickets.refetch()} />}>
          <ThemedText type="title" accessibilityRole="header">
            {strings.tabs.tickets}
          </ThemedText>
          <Button label={strings.studentScan.open} icon="scan" onPress={() => router.push('/checkin')} />
          {tickets.data?.offline ? <Notice tone="warning">{t.offline}</Notice> : null}
          {tickets.isPending ? <SkeletonList rows={2} cover /> : null}
          {tickets.error ? <Notice tone="danger">{errorMessage(tickets.error)}</Notice> : null}
          {list && !list.length ? (
            <>
              <Notice>{t.empty}</Notice>
              <Button label={t.browse} variant="secondary" onPress={() => router.push('/')} />
            </>
          ) : null}
          {list?.map((ticket) => <TicketCard key={ticket.registrationId} ticket={ticket} />)}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.three,
  },
  ticket: { borderRadius: Radius.surface, overflow: 'hidden' },
  cloth: { height: 108 },
  details: { padding: Spacing.three, gap: Spacing.one },
  tear: { height: 24, justifyContent: 'center' },
  perforation: { marginHorizontal: Spacing.four, borderTopWidth: 2, borderStyle: 'dashed' },
  notch: { position: 'absolute', width: 24, height: 24, borderRadius: 12 },
  notchLeft: { left: -12 },
  notchRight: { right: -12 },
  entry: { alignItems: 'center', gap: Spacing.two, padding: Spacing.three },
  qr: { padding: Spacing.three, backgroundColor: '#FFFFFF', borderRadius: Radius.control },
  code: { textAlign: 'center' },
});
