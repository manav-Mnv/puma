// The host's questions, answered before registering or joining the waiting list.
import { StyleSheet, View } from 'react-native';

import { Checkbox } from './checkbox';
import { ChipGroup } from './chip-group';
import { TextField } from './text-field';
import { ThemedText } from './themed-text';

import { Spacing } from '@/constants/theme';
import type { Answers, EventQuestion } from '@/lib/api/platform.types';
import { strings } from '@/lib/strings';

const t = strings.events.questions;
const LINK = /^https?:\/\/[^\s/]+[^\s]*$/;

/** The parts of a question these fields need. */
type Asked = Pick<EventQuestion, 'id' | 'label' | 'kind' | 'required' | 'help' | 'options'>;

/** What to send, and what is still wrong. Blank optional answers are left out. */
export function readAnswers(questions: Asked[], values: Answers, needed: (label: string) => string = t.needed) {
  const answers: Answers = {};
  const problems: string[] = [];
  for (const q of questions) {
    const raw = values[q.id];
    let value = typeof raw === 'string' ? raw.trim() : raw;
    // The host can remove a choice after it was picked; it has no box left to untick.
    const options = q.options as string[] | null;
    if (options && Array.isArray(value)) value = value.filter((v) => options.includes(v));
    else if (options && typeof value === 'string' && !options.includes(value)) value = '';
    const blank = !value || (Array.isArray(value) && !value.length);
    if (blank) {
      if (q.required) problems.push(needed(q.label));
    } else if (q.kind === 'link' && !LINK.test(value as string)) {
      problems.push(t.link(q.label));
    } else {
      answers[q.id] = value as Answers[string];
    }
  }
  return { answers, problems };
}

type Props = { questions: Asked[]; values: Answers; onChange: (values: Answers) => void; title?: string };

export function RegisterQuestions({ questions, values, onChange, title = t.title }: Props) {
  return (
    <View style={styles.box}>
      <ThemedText type="heading">{title}</ThemedText>
      {questions.map((q) => (
        <Question key={q.id} question={q} value={values[q.id]} onChange={(v) => onChange({ ...values, [q.id]: v })} />
      ))}
    </View>
  );
}

function Question({
  question: q,
  value,
  onChange,
}: {
  question: Asked;
  value: Answers[string] | undefined;
  onChange: (value: Answers[string]) => void;
}) {
  const label = q.required ? t.required(q.label) : t.optional(q.label);
  const options = Array.isArray(q.options) ? (q.options as string[]) : [];
  const chosen = Array.isArray(value) ? value : [];

  if (q.kind === 'checkbox') return <Checkbox label={label} checked={value === true} onChange={onChange} />;
  if (q.kind === 'single_choice') {
    return (
      <ChipGroup
        label={label}
        options={options.map((o) => ({ value: o, label: o }))}
        value={typeof value === 'string' ? value : null}
        onChange={onChange}
      />
    );
  }
  if (q.kind === 'multiple_choice') {
    return (
      <View>
        <ThemedText type="smallBold">{label}</ThemedText>
        {options.map((o) => (
          <Checkbox
            key={o}
            label={o}
            checked={chosen.includes(o)}
            onChange={(on) => onChange(on ? [...chosen, o] : chosen.filter((x) => x !== o))}
          />
        ))}
      </View>
    );
  }
  return (
    <TextField
      label={label}
      hint={q.help ?? undefined}
      value={typeof value === 'string' ? value : ''}
      onChangeText={onChange}
      multiline={q.kind === 'long_text'}
      maxLength={q.kind === 'long_text' ? 3000 : q.kind === 'link' ? 500 : 300}
      autoCapitalize={q.kind === 'link' ? 'none' : undefined}
      keyboardType={q.kind === 'link' ? 'url' : undefined}
    />
  );
}

const styles = StyleSheet.create({
  box: { gap: Spacing.three },
});
