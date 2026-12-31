import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { ChipGroup } from '@/components/chip-group';
import {
  SAMPLES_ENABLED,
  SAMPLE_REGISTER_EVENTS,
  findSampleRegisterEvent,
  type SampleQuestion,
} from '@/components/sample-t51-rest-data';
import { Card, Notice, Screen, SectionTitle } from '@/components/screen';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { formatEventDate } from '@/lib/datetime';
import { strings } from '@/lib/strings';
import { t51Rest } from '@/lib/strings/t51-rest';

const t = t51Rest.register;

type AudienceRole = 'student' | 'guest';
type FormMode = 'full' | 'pending';
type AnswerValue = string | string[] | boolean | null;

const AUDIENCE_OPTIONS = [
  { value: 'student' as const, label: t.roleStudent },
  { value: 'guest' as const, label: t.roleGuest },
];

const MODE_OPTIONS = [
  { value: 'full' as const, label: t.modeFull },
  { value: 'pending' as const, label: t.modePending },
];

const SAMPLE_EVENT_OPTIONS = SAMPLE_REGISTER_EVENTS.map((ev) => ({
  value: ev.id,
  label: ev.title,
}));

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isAnswered(question: SampleQuestion, value: AnswerValue | undefined): boolean {
  switch (question.type) {
    case 'short_text':
    case 'long_text':
    case 'link':
      return typeof value === 'string' && value.trim().length > 0;
    case 'single_choice':
      return typeof value === 'string' && value.length > 0;
    case 'multiple_choice':
      return Array.isArray(value) && value.length > 0;
    case 'checkbox':
      return value === true;
  }
}

function formatAnswerSummary(question: SampleQuestion, value: AnswerValue | undefined): string {
  if (question.type === 'checkbox') return value === true ? t.answerYes : t.answerNo;
  if (question.type === 'multiple_choice') {
    if (!Array.isArray(value) || !value.length) return t.emptyAnswer;
    return value
      .map((val) => question.options?.find((opt) => opt.value === val)?.label ?? val)
      .join(', ');
  }
  if (question.type === 'single_choice') {
    if (typeof value !== 'string' || !value) return t.emptyAnswer;
    return question.options?.find((opt) => opt.value === value)?.label ?? value;
  }
  return typeof value === 'string' && value.trim() ? value.trim() : t.emptyAnswer;
}

export default function RegisterScreen() {
  const { id, mode, from } = useLocalSearchParams<{ id?: string; mode?: string; from?: string }>();
  const isSample = !id || id.startsWith('sample-');
  const event = isSample && SAMPLES_ENABLED ? findSampleRegisterEvent(id) : undefined;

  const [formMode, setFormMode] = useState<FormMode>(mode === 'pending' ? 'pending' : 'full');
  const [prevId, setPrevId] = useState<string | undefined>(id);
  const [prevMode, setPrevMode] = useState<string | undefined>(mode);
  const [audience, setAudience] = useState<AudienceRole>('student');
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Sync form state immediately when the route `id` or `mode` query param changes (no effect cascade).
  if (id !== prevId || mode !== prevMode) {
    setPrevId(id);
    setPrevMode(mode);
    setFormMode(mode === 'pending' ? 'pending' : 'full');
    if (id !== prevId) {
      setAudience('student');
      setAnswers({});
    }
    setSubmitted(false);
    setValidationError(null);
  }

  const backTo: Href =
    from === 'inbox'
      ? '/inbox'
      : from === 'profile' || mode === 'pending'
        ? '/profile'
        : SAMPLES_ENABLED && id
          ? ({ pathname: '/event/[id]', params: { id } } as const)
          : '/';
  const backLabel =
    from === 'inbox'
      ? t.backToInbox
      : from === 'profile' || mode === 'pending'
        ? t.backToProfile
        : strings.events.back;

  if (!isSample && id) {
    return <Redirect href={{ pathname: '/event/[id]', params: { id } }} />;
  }

  function handleReturn() {
    if (from === 'inbox') {
      router.replace('/inbox');
      return;
    }
    if (from === 'profile') {
      router.replace('/profile');
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(backTo);
  }

  if (!event) {
    return (
      <Screen title={t.title} backTo={backTo}>
        <Notice tone="warning">{t.notFound}</Notice>
        {SAMPLES_ENABLED ? (
          <>
            <ThemedText type="small">{t.notFoundHint}</ThemedText>
            <ChipGroup
              label={t.switchLabel}
              options={SAMPLE_EVENT_OPTIONS}
              value={null}
              onChange={(nextId) =>
                router.replace({ pathname: '/event/[id]/register', params: { id: nextId } } as Href)
              }
            />
          </>
        ) : null}
      </Screen>
    );
  }

  const hasLateQuestions = event.questions.some((q) => q.isLate);
  const pendingActive = formMode === 'pending';
  const visibleQuestions = pendingActive ? event.questions.filter((q) => q.isLate) : event.questions;
  const guestBlocked = !pendingActive && audience === 'guest' && !event.guestsAllowed;

  function setAnswer(questionId: string, value: AnswerValue) {
    setValidationError(null);
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }

  function toggleMultiOption(questionId: string, optionValue: string) {
    setValidationError(null);
    setAnswers((prev) => {
      const current = Array.isArray(prev[questionId]) ? (prev[questionId] as string[]) : [];
      const exists = current.includes(optionValue);
      return {
        ...prev,
        [questionId]: exists ? current.filter((v) => v !== optionValue) : [...current, optionValue],
      };
    });
  }

  function handleSubmit() {
    if (guestBlocked) return;
    for (const q of visibleQuestions) {
      const val = answers[q.id];
      if (q.required && !isAnswered(q, val)) {
        setValidationError(t.validationRequired);
        return;
      }
      if (q.type === 'link' && typeof val === 'string' && val.trim().length > 0 && !isValidHttpUrl(val)) {
        setValidationError(t.validationLink);
        return;
      }
    }
    setValidationError(null);
    setSubmitted(true);
  }

  const headerTitle = pendingActive ? t.pendingTitle : t.title;

  return (
    <Screen title={headerTitle} backTo={backTo}>
      <Notice tone="info">{pendingActive ? t.pendingBanner : t.sampleBanner}</Notice>

      <Card>
        <View style={styles.cardTop}>
          <ThemedText type="heading" style={styles.flex}>
            {event.title}
          </ThemedText>
          <Tag
            label={event.guestsAllowed ? t.audienceGuestAllowed : t.audienceStudentOnly}
            tone={event.guestsAllowed ? 'success' : 'info'}
          />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {event.daysLabel} · {formatEventDate(event.starts_at)} · {event.venue}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {event.organizer}
        </ThemedText>
      </Card>

      {hasLateQuestions ? (
        <ChipGroup
          label={t.modeLabel}
          hideLabel
          options={MODE_OPTIONS}
          value={formMode}
          onChange={(next) => {
            setSubmitted(false);
            setValidationError(null);
            setFormMode(next);
          }}
        />
      ) : null}

      {isSample ? (
        <ChipGroup
          label={t.switchLabel}
          options={SAMPLE_EVENT_OPTIONS}
          value={event.id}
          onChange={(nextId) => {
            setSubmitted(false);
            setAnswers({});
            setValidationError(null);
            setFormMode('full');
            router.replace({ pathname: '/event/[id]/register', params: { id: nextId } } as Href);
          }}
        />
      ) : null}

      {!pendingActive && event.clashesWithTitle && event.clashWindow ? (
        <Notice tone="warning">
          {`${t.clashTitle}: ${t.clashBody(event.clashesWithTitle, event.clashWindow)}`}
        </Notice>
      ) : null}

      {submitted ? (
        <Card>
          <Notice tone="success">{pendingActive ? t.confirmedPendingTitle : t.confirmedTitle}</Notice>
          <ThemedText type="small">
            {pendingActive ? t.confirmedPendingBody(event.title) : t.confirmedBody(event.title)}
          </ThemedText>
          {!pendingActive && audience === 'guest' ? (
            <ThemedText type="smallBold">{t.confirmedGuestNote}</ThemedText>
          ) : null}
          {visibleQuestions.length ? (
            <View style={styles.summaryList}>
              <ThemedText type="smallBold">{t.confirmedSummaryHeading}</ThemedText>
              {visibleQuestions.map((q) => (
                <View key={q.id} style={styles.summaryRow}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {q.prompt}
                  </ThemedText>
                  <ThemedText type="smallBold">{formatAnswerSummary(q, answers[q.id])}</ThemedText>
                </View>
              ))}
            </View>
          ) : null}
          <Button label={t.editAnswers} variant="secondary" onPress={() => setSubmitted(false)} />
          <Button label={backLabel} variant="plain" onPress={handleReturn} />
        </Card>
      ) : (
        <>
          {isSample && !pendingActive ? (
            <View style={styles.block}>
              <ChipGroup
                label={t.registeringAsLabel}
                options={AUDIENCE_OPTIONS}
                value={audience}
                onChange={(next) => {
                  setValidationError(null);
                  setAudience(next);
                }}
              />
              {guestBlocked ? <Notice tone="danger">{t.guestBlockedNotice}</Notice> : null}
            </View>
          ) : null}

          <SectionTitle>{pendingActive ? t.pendingQuestionsTitle : t.questionsTitle}</SectionTitle>

          {!visibleQuestions.length ? (
            <Notice>{pendingActive ? t.noPendingQuestions : t.noQuestions}</Notice>
          ) : (
            visibleQuestions.map((q) => {
              const current = answers[q.id];
              return (
                <Card key={q.id}>
                  <View style={styles.tagsRow}>
                    <Tag label={q.required ? t.requiredTag : t.optionalTag} tone={q.required ? 'danger' : 'info'} />
                    {q.isLate ? <Tag label={t.lateTag} tone="warning" /> : null}
                  </View>

                  {q.type === 'short_text' ? (
                    <TextField
                      label={q.prompt}
                      hint={q.hint}
                      placeholder={t.shortTextPlaceholder}
                      value={typeof current === 'string' ? current : ''}
                      onChangeText={(text) => setAnswer(q.id, text)}
                    />
                  ) : null}

                  {q.type === 'long_text' ? (
                    <TextField
                      label={q.prompt}
                      hint={q.hint}
                      placeholder={t.longTextPlaceholder}
                      multiline
                      numberOfLines={4}
                      textAlignVertical="top"
                      style={styles.multiline}
                      value={typeof current === 'string' ? current : ''}
                      onChangeText={(text) => setAnswer(q.id, text)}
                    />
                  ) : null}

                  {q.type === 'single_choice' && q.options ? (
                    <ChipGroup
                      label={q.prompt}
                      options={q.options}
                      value={typeof current === 'string' ? current : null}
                      onChange={(val) => setAnswer(q.id, val)}
                    />
                  ) : null}

                  {q.type === 'multiple_choice' && q.options ? (
                    <View style={styles.multiBlock}>
                      <ThemedText type="smallBold">{q.prompt}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {t.multiChoiceHint}
                      </ThemedText>
                      {q.options.map((opt) => {
                        const selected = Array.isArray(current) && current.includes(opt.value);
                        return (
                          <Checkbox
                            key={opt.value}
                            label={opt.label}
                            checked={selected}
                            onChange={() => toggleMultiOption(q.id, opt.value)}
                          />
                        );
                      })}
                    </View>
                  ) : null}

                  {q.type === 'checkbox' ? (
                    <View style={styles.multiBlock}>
                      <ThemedText type="smallBold">{q.prompt}</ThemedText>
                      <Checkbox
                        label={q.checkboxLabel ?? q.prompt}
                        checked={current === true}
                        onChange={(checked) => setAnswer(q.id, checked)}
                      />
                    </View>
                  ) : null}

                  {q.type === 'link' ? (
                    <TextField
                      label={q.prompt}
                      hint={q.hint}
                      placeholder={t.linkPlaceholder}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      inputMode="url"
                      value={typeof current === 'string' ? current : ''}
                      onChangeText={(text) => setAnswer(q.id, text)}
                    />
                  ) : null}
                </Card>
              );
            })
          )}

          {validationError ? <Notice tone="danger">{validationError}</Notice> : null}

          {pendingActive && !visibleQuestions.length ? null : (
            <Button
              label={pendingActive ? t.submitPending : t.submit}
              disabled={guestBlocked}
              onPress={handleSubmit}
            />
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  block: { gap: Spacing.two },
  multiBlock: { gap: Spacing.one },
  multiline: { minHeight: 112, paddingTop: Spacing.two, paddingBottom: Spacing.two },
  summaryList: { gap: Spacing.two, marginTop: Spacing.one },
  summaryRow: { gap: 2 },
});
