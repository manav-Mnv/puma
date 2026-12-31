import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from './badge';
import { Button } from './button';
import { Checkbox } from './checkbox';
import { ChipGroup } from './chip-group';
import { Icon } from './icon';
import type {
  SampleAgendaItem,
  SampleContact,
  SampleEventDay,
  SampleFaq,
  SampleQuestion,
  SampleSpeaker,
  SampleTeamMember,
} from './sample-t51-data';
import { Notice, SectionTitle } from './screen';
import { Tag } from './tag';
import { TextField } from './text-field';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { Paint, Radius, ReadingWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { badgeFor } from '@/lib/design/badge';
import { strings } from '@/lib/strings';
import { t51Strings } from '@/lib/strings/t51';

const t = t51Strings.eventDetail;

export function EventMetaTags({ dayCount, guestsAllowed }: { dayCount: number; guestsAllowed: boolean }) {
  return (
    <View style={styles.tagRow}>
      {dayCount > 1 ? <Tag label={t51Strings.filters.multiDay(dayCount)} /> : null}
      <Tag label={guestsAllowed ? t.guestsAllowed : t.studentsOnly} tone={guestsAllowed ? 'warning' : 'info'} />
    </View>
  );
}

export function EventScheduleSection({
  days,
  venue,
  mapUrl,
  organizerName,
  instituteName,
  departmentName,
  guestsAllowed,
}: {
  days: SampleEventDay[];
  venue: string;
  mapUrl: string;
  organizerName: string;
  instituteName: string;
  departmentName: string;
  guestsAllowed: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.scheduleList}>
        {days.map((day) => (
          <View key={day.dayNumber} style={styles.scheduleRow}>
            <Icon name="calendar" size={18} />
            <ThemedText type="smallBold" style={styles.flex}>
              {days.length > 1
                ? `${t.dayLabel(day.dayNumber)}: ${day.dateLabel}, ${strings.events.istTime(`${day.startTime} – ${day.endTime}`)}`
                : `${day.dateLabel}, ${strings.events.istTime(`${day.startTime} – ${day.endTime}`)}`}
            </ThemedText>
          </View>
        ))}
        <View style={styles.scheduleRow}>
          <Icon name="pin" size={18} />
          <View style={styles.flex}>
            <ThemedText type="smallBold">{venue}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {`${organizerName} · ${departmentName}`}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {instituteName}
            </ThemedText>
          </View>
        </View>
      </View>
      {guestsAllowed ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t.guestsNote}
        </ThemedText>
      ) : null}
      {isValidHttpUrl(mapUrl) ? (
        <Button
          label={t.openMap}
          icon="pin"
          variant="secondary"
          onPress={() => {
            Linking.openURL(mapUrl).catch(() => undefined);
          }}
        />
      ) : null}
    </View>
  );
}

export function EventAgendaSection({ days, agenda }: { days: SampleEventDay[]; agenda: SampleAgendaItem[] }) {
  const theme = useTheme();
  const [selectedDay, setSelectedDay] = useState<'all' | number>('all');

  if (!agenda.length) return null;

  const dayOptions = [
    { value: 'all' as const, label: t.allDays },
    ...days.map((d) => ({ value: d.dayNumber, label: t.dayLabel(d.dayNumber) })),
  ];
  const visible = selectedDay === 'all' ? agenda : agenda.filter((item) => item.dayNumber === selectedDay);

  return (
    <View style={styles.section}>
      <SectionTitle>{t.agendaTitle}</SectionTitle>
      {days.length > 1 ? (
        <ChipGroup label={t.daysTitle} hideLabel options={dayOptions} value={selectedDay} onChange={setSelectedDay} />
      ) : null}
      <View style={styles.stack}>
        {visible.map((item, idx) => (
          <View
            key={`${item.dayNumber}-${item.time}-${idx}`}
            style={[styles.agendaRow, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.agendaTime}>
              {days.length > 1 ? (
                <ThemedText type="smallBold" themeColor="textSecondary">
                  {t.dayLabel(item.dayNumber)}
                </ThemedText>
              ) : null}
              <ThemedText type="smallBold">{item.time}</ThemedText>
            </View>
            <View style={styles.flex}>
              <ThemedText type="smallBold">{item.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.agendaRoom(item.room)}
              </ThemedText>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function EventSpeakersSection({ speakers }: { speakers: SampleSpeaker[] }) {
  const theme = useTheme();
  if (!speakers.length) return null;

  return (
    <View style={styles.section}>
      <SectionTitle>{t.speakersTitle}</SectionTitle>
      <View style={styles.stack}>
        {speakers.map((speaker) => (
          <View key={speaker.name} style={[styles.personRow, { backgroundColor: theme.backgroundElement }]}>
            <Badge badge={badgeFor(speaker.name, 'person')} size={52} />
            <View style={styles.flex}>
              <ThemedText type="smallBold">{speaker.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {speaker.role}
              </ThemedText>
              <ThemedText type="small">{speaker.topic}</ThemedText>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function EventTeamSection({
  team,
  isSignedIn,
  isRegistered,
  hiddenPhoneIds,
  onToggleOwnPhone,
}: {
  team: SampleTeamMember[];
  isSignedIn: boolean;
  isRegistered: boolean;
  hiddenPhoneIds: Record<string, boolean>;
  onToggleOwnPhone: (memberId: string) => void;
}) {
  const theme = useTheme();
  if (!team.length) return null;

  return (
    <View style={styles.section}>
      <SectionTitle>{t.teamTitle}</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        {t.privacyNote}
      </ThemedText>
      <View style={styles.stack}>
        {team.map((member) => {
          const isHiddenBySelf = Boolean(hiddenPhoneIds[member.id]);
          const hasConsentedPhone = Boolean(member.phone && member.phoneConsentAccepted && !isHiddenBySelf);
          const canSeePhone = hasConsentedPhone && isSignedIn && isRegistered;
          const displayName = member.isCurrentUserSample && isSignedIn ? t.youLabel(member.name) : member.name;

          return (
            <View key={member.id} style={[styles.teamCard, { backgroundColor: theme.backgroundElement }]}>
              <View style={styles.personTop}>
                {member.phoneConsentAccepted ? (
                  <Badge badge={badgeFor(member.name, 'person')} size={48} />
                ) : (
                  <View style={[styles.avatarPlaceholder, { backgroundColor: theme.background }]}>
                    <Icon name="user" size={22} />
                  </View>
                )}
                <View style={styles.flex}>
                  <ThemedText type="smallBold">{displayName}</ThemedText>
                  <Tag label={t.teamRoles[member.role]} tone={member.role === 'Team lead' ? 'warning' : 'info'} />
                </View>
              </View>
              {canSeePhone ? (
                <View style={styles.phoneRow}>
                  <ThemedText type="smallBold">{member.phone}</ThemedText>
                </View>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  {isHiddenBySelf
                    ? t.phoneHiddenByMember
                    : !member.phone || !member.phoneConsentAccepted
                      ? t.phoneNotShared
                      : t.phoneVisibleRegistered}
                </ThemedText>
              )}
              {member.isCurrentUserSample && isSignedIn && member.phone ? (
                <Button
                  label={isHiddenBySelf ? t.restoreMyNumber : t.removeMyNumber}
                  variant="plain"
                  onPress={() => onToggleOwnPhone(member.id)}
                />
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function EventFaqSection({ faqs }: { faqs: SampleFaq[] }) {
  const theme = useTheme();
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  if (!faqs.length) return null;

  return (
    <View style={styles.section}>
      <SectionTitle>{t.faqTitle}</SectionTitle>
      <View style={styles.stack}>
        {faqs.map((faq, idx) => {
          const open = openIndex === idx;
          return (
            <View key={faq.question} style={[styles.faqCard, { backgroundColor: theme.backgroundElement }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                onPress={() => setOpenIndex(open ? null : idx)}
                style={styles.faqHeader}>
                <ThemedText type="smallBold" style={styles.flex}>
                  {faq.question}
                </ThemedText>
                <Icon name={open ? 'close' : 'plus'} size={18} />
              </Pressable>
              {open ? <ThemedText type="small">{faq.answer}</ThemedText> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function EventContactSection({ contact }: { contact: SampleContact }) {
  const theme = useTheme();
  const isEmail = contact.value.includes('@');

  return (
    <View style={styles.section}>
      <SectionTitle>{t.contactTitle}</SectionTitle>
      {isEmail ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${contact.label}: ${contact.value}`}
          onPress={() => {
            Linking.openURL(`mailto:${contact.value}`).catch(() => undefined);
          }}
          style={[styles.contactCard, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.flex}>
            <ThemedText type="smallBold">{contact.label}</ThemedText>
            <ThemedText type="small" style={styles.underlined}>
              {contact.value}
            </ThemedText>
          </View>
          <Icon name="next" size={20} />
        </Pressable>
      ) : (
        <View style={[styles.contactCard, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.flex}>
            <ThemedText type="smallBold">{contact.label}</ThemedText>
            <ThemedText type="small">{contact.value}</ThemedText>
          </View>
        </View>
      )}
    </View>
  );
}

type AnswerValue = string | string[] | boolean;

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function EventQuestionsModal({
  visible,
  eventTitle,
  questions,
  clashesWithTitle,
  body,
  submitLabel,
  serverError,
  submitting,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  eventTitle: string;
  questions: SampleQuestion[];
  clashesWithTitle?: string;
  body?: string;
  submitLabel?: string;
  /** Error from the last submit. Answers stay filled in so they can be fixed. */
  serverError?: string | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (answers: Record<string, AnswerValue>) => void;
}) {
  const theme = useTheme();
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [error, setError] = useState<string | null>(null);
  const hasLateQuestion = questions.some((q) => q.addedLate);

  function setValue(id: string, value: AnswerValue) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    if (error) setError(null);
  }

  function toggleMulti(id: string, option: string) {
    const current = Array.isArray(answers[id]) ? (answers[id] as string[]) : [];
    const next = current.includes(option) ? current.filter((x) => x !== option) : [...current, option];
    setValue(id, next);
  }

  function submit() {
    for (const q of questions) {
      const value = answers[q.id];
      if (q.required) {
        if (q.type === 'checkbox' && value !== true) {
          setError(t.missingRequired);
          return;
        }
        if (q.type === 'multiple_choice' && (!Array.isArray(value) || value.length === 0)) {
          setError(t.missingRequired);
          return;
        }
        if (
          (q.type === 'short_text' || q.type === 'long_text' || q.type === 'single_choice' || q.type === 'link') &&
          (typeof value !== 'string' || !value.trim())
        ) {
          setError(t.missingRequired);
          return;
        }
      }
      if (q.type === 'link' && typeof value === 'string' && value.trim() && !isValidHttpUrl(value)) {
        setError(t.invalidLink);
        return;
      }
    }
    setError(null);
    onSubmit(answers);
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex}>
          <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.modalInner}>
              <ThemedText type="title" accessibilityRole="header">
                {t.questionsModalTitle}
              </ThemedText>
              <ThemedText type="small">{`${eventTitle} — ${body ?? t.questionsModalBody}`}</ThemedText>

              {clashesWithTitle ? (
                <Notice tone="warning">{`${t.clashTitle}: ${t.clashBody(clashesWithTitle)}`}</Notice>
              ) : null}

              {hasLateQuestion ? <Notice tone="info">{t.lateQuestionNotice}</Notice> : null}

              {questions.map((q) => (
                <View key={q.id} style={[styles.questionCard, { backgroundColor: theme.backgroundElement }]}>
                  <View style={styles.questionMeta}>
                    <Tag label={q.required ? t.requiredTag : t.optionalTag} tone={q.required ? 'warning' : 'info'} />
                    {q.addedLate ? <Tag label={t.lateQuestionBadge} tone="danger" /> : null}
                  </View>
                  {q.help ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {q.help}
                    </ThemedText>
                  ) : null}

                  {q.type === 'short_text' ? (
                    <TextField
                      label={q.label}
                      placeholder={t.shortTextPlaceholder}
                      value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                      onChangeText={(text) => setValue(q.id, text)}
                    />
                  ) : null}

                  {q.type === 'long_text' ? (
                    <TextField
                      label={q.label}
                      placeholder={t.longTextPlaceholder}
                      value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                      onChangeText={(text) => setValue(q.id, text)}
                      multiline
                      numberOfLines={3}
                      style={styles.multiline}
                    />
                  ) : null}

                  {q.type === 'single_choice' ? (
                    <ChipGroup
                      label={q.label}
                      options={(q.options ?? []).map((opt) => ({ value: opt, label: opt }))}
                      value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : null}
                      onChange={(val) => setValue(q.id, val)}
                    />
                  ) : null}

                  {q.type === 'multiple_choice' ? (
                    <View style={styles.multiGroup}>
                      <ThemedText type="smallBold">{q.label}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {t.selectMultipleHint}
                      </ThemedText>
                      <View style={styles.multiRow}>
                        {(q.options ?? []).map((opt) => {
                          const selected = Array.isArray(answers[q.id]) && (answers[q.id] as string[]).includes(opt);
                          return (
                            <Pressable
                              key={opt}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: selected }}
                              accessibilityLabel={opt}
                              onPress={() => toggleMulti(q.id, opt)}
                              style={[
                                styles.multiChip,
                                { backgroundColor: selected ? theme.primary : Paint.white },
                              ]}>
                              {selected ? <Icon name="check" size={16} color={theme.onPrimary} strokeWidth={3} /> : null}
                              <ThemedText
                                type="small"
                                style={{ fontWeight: 500, color: selected ? theme.onPrimary : Paint.ink }}>
                                {opt}
                              </ThemedText>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  {q.type === 'checkbox' ? (
                    <Checkbox
                      label={q.label}
                      checked={answers[q.id] === true}
                      onChange={(checked) => setValue(q.id, checked)}
                    />
                  ) : null}

                  {q.type === 'link' ? (
                    <TextField
                      label={q.label}
                      placeholder={t.linkPlaceholder}
                      value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                      onChangeText={(text) => setValue(q.id, text)}
                      keyboardType="url"
                      inputMode="url"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  ) : null}
                </View>
              ))}

              {error || serverError ? <Notice tone="danger">{error ?? serverError}</Notice> : null}

              <Button label={submitLabel ?? t.submitRegistration} loading={submitting} onPress={submit} />
              <Button label={strings.common.notNow} variant="plain" onPress={onClose} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, alignItems: 'center' },
  card: { padding: Spacing.three, borderRadius: Radius.surface - 8, gap: Spacing.three },
  scheduleList: { gap: Spacing.two },
  scheduleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  section: { gap: Spacing.two },
  stack: { gap: Spacing.two },
  agendaRow: { flexDirection: 'row', gap: Spacing.three, padding: Spacing.three, borderRadius: Radius.control },
  agendaTime: { width: 88, gap: 2 },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.control,
  },
  teamCard: { padding: Spacing.three, borderRadius: Radius.control, gap: Spacing.two },
  avatarPlaceholder: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  personTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  phoneRow: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  underlined: { textDecorationLine: 'underline' },
  faqCard: { padding: Spacing.three, borderRadius: Radius.control, gap: Spacing.two },
  faqHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.control,
  },
  modalScroll: { flexGrow: 1, padding: Spacing.four, paddingTop: Spacing.five },
  modalInner: { width: '100%', maxWidth: ReadingWidth, alignSelf: 'center', gap: Spacing.three },
  questionCard: { padding: Spacing.three, borderRadius: Radius.control, gap: Spacing.two },
  questionMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  multiline: { minHeight: 92, paddingTop: Spacing.two, textAlignVertical: 'top' },
  multiGroup: { gap: Spacing.two },
  multiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  multiChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
  },
});
