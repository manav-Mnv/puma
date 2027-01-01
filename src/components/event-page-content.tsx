import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Badge } from './badge';
import { Button } from './button';
import { ChipGroup } from './chip-group';
import { Icon } from './icon';
import { Notice, SectionTitle } from './screen';
import { Tag } from './tag';
import { TeamConsent } from './team-consent';
import { ThemedText } from './themed-text';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useEventPageContent, type EventAgendaItem } from '@/lib/api/event-page';
import { formatClockTime } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { strings } from '@/lib/strings';

const t = strings.events.page;

function open(url: string) {
  Linking.openURL(url).catch(() => undefined);
}

/** A number or an email address to press. */
function ContactLink({ url, text }: { url: string; text: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={text} onPress={() => open(url)} style={styles.link}>
      <ThemedText type="smallBold" style={styles.underlined}>
        {text}
      </ThemedText>
    </Pressable>
  );
}

function Agenda({ items, days }: { items: EventAgendaItem[]; days: { id: number; day_no: number }[] }) {
  const theme = useTheme();
  const [selected, setSelected] = useState(0);
  const dayNo = new Map(days.map((day) => [day.id, day.day_no]));
  const manyDays = days.length > 1;
  // The database sorts by time; days come first here.
  const sorted = [...items].sort((a, b) => (dayNo.get(a.event_day_id) ?? 0) - (dayNo.get(b.event_day_id) ?? 0));
  // Only days that have something get a choice; a choice that has gone falls back to all days.
  const filled = days.filter((day) => items.some((item) => item.event_day_id === day.id));
  const picked = filled.some((day) => day.day_no === selected) ? selected : 0;
  const shown = picked ? sorted.filter((item) => dayNo.get(item.event_day_id) === picked) : sorted;

  return (
    <View style={styles.section}>
      <SectionTitle>{t.agenda}</SectionTitle>
      {filled.length > 1 ? (
        <ChipGroup
          label={strings.events.days.title}
          hideLabel
          options={[
            { value: 0, label: t.allDays },
            ...filled.map((day) => ({ value: day.day_no, label: strings.events.days.day(day.day_no, null) })),
          ]}
          value={picked}
          onChange={setSelected}
        />
      ) : null}
      {shown.map((item) => (
        <View key={item.id} style={[styles.card, styles.row, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.time}>
            {manyDays && !picked ? (
              <ThemedText type="smallBold" themeColor="textSecondary">
                {strings.events.days.day(dayNo.get(item.event_day_id) ?? 1, null)}
              </ThemedText>
            ) : null}
            <ThemedText type="smallBold">{formatClockTime(item.start_time)}</ThemedText>
            {item.end_time ? (
              <ThemedText type="small" themeColor="textSecondary">
                {t.until(formatClockTime(item.end_time))}
              </ThemedText>
            ) : null}
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold">{item.title}</ThemedText>
            {item.room ? (
              <ThemedText type="small" themeColor="textSecondary">
                {item.room}
              </ThemedText>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Each part shows only when someone filled it in. */
export function EventPageContent({ eventId, days }: { eventId: string; days: { id: number; day_no: number }[] }) {
  const theme = useTheme();
  const page = useEventPageContent(eventId);
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const card = [styles.card, { backgroundColor: theme.backgroundElement }];
  const { contact, contactPhone } = page;

  return (
    <>
      {page.failed ? (
        <>
          <Notice tone="danger">{t.failed}</Notice>
          <Button label={strings.common.retry} variant="secondary" onPress={page.retry} />
        </>
      ) : null}

      {/* Without the days the times of several days would run together. */}
      {page.agenda.length && days.length ? <Agenda items={page.agenda} days={days} /> : null}

      {page.speakers.length ? (
        <View style={styles.section}>
          <SectionTitle>{t.speakers}</SectionTitle>
          {page.speakers.map((speaker) => (
            <View key={speaker.id} style={[card, styles.row, styles.centred]}>
              <Badge badge={badgeFor(speaker.name, 'person')} size={52} />
              <View style={styles.flex}>
                <ThemedText type="smallBold">{speaker.name}</ThemedText>
                {speaker.designation ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {speaker.designation}
                  </ThemedText>
                ) : null}
                {speaker.topic ? <ThemedText type="small">{speaker.topic}</ThemedText> : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {page.team.length ? (
        <View style={styles.section}>
          <SectionTitle>{t.team}</SectionTitle>
          {page.team.map((member, index) => {
            const name = member.full_name ?? strings.helpers.noName;
            return (
              <View key={index} style={card}>
                <View style={[styles.row, styles.centred]}>
                  <Badge badge={badgeFor(name, 'person')} size={48} />
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{member.is_me ? t.you(name) : name}</ThemedText>
                    <Tag
                      label={member.is_team_lead ? t.teamLead : t.roles[member.role]}
                      tone={member.role === 'event_admin' ? 'warning' : 'info'}
                    />
                  </View>
                </View>
                {member.phone ? <ContactLink url={`tel:${member.phone}`} text={member.phone} /> : null}
              </View>
            );
          })}
        </View>
      ) : null}

      <TeamConsent eventId={eventId} />

      {page.faqs.length ? (
        <View style={styles.section}>
          <SectionTitle>{t.faqs}</SectionTitle>
          {page.faqs.map((faq) => {
            const shown = openFaq === faq.id;
            return (
              <View key={faq.id} style={card}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: shown }}
                  aria-expanded={shown}
                  onPress={() => setOpenFaq(shown ? null : faq.id)}
                  style={styles.question}>
                  <ThemedText type="smallBold" style={styles.flex}>
                    {faq.question}
                  </ThemedText>
                  <Icon name={shown ? 'close' : 'plus'} size={18} />
                </Pressable>
                {shown ? <ThemedText type="small">{faq.answer}</ThemedText> : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {contact ? (
        <View style={styles.section}>
          <SectionTitle>{t.contact}</SectionTitle>
          <View style={card}>
            <ThemedText type="smallBold">{contact.name}</ThemedText>
            {contact.email ? <ContactLink url={`mailto:${contact.email}`} text={contact.email} /> : null}
            {contactPhone ? <ContactLink url={`tel:${contactPhone}`} text={contactPhone} /> : null}
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2, alignItems: 'flex-start' },
  section: { gap: Spacing.two },
  card: { padding: Spacing.three, borderRadius: Radius.control, gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.three },
  centred: { alignItems: 'center' },
  time: { width: 88, gap: 2 },
  question: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  underlined: { textDecorationLine: 'underline' },
});
