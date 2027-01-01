// Questions the host added after this person registered or joined the waiting list.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from './button';
import { readAnswers, RegisterQuestions } from './register-questions';
import { Notice } from './screen';

import { Spacing } from '@/constants/theme';
import { useAnswerEventQuestions, useMyPendingQuestions, type Answers } from '@/lib/api/questions';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.events.questions.late;

export function LateQuestions({ eventId }: { eventId: string }) {
  const pending = useMyPendingQuestions(eventId);
  const send = useAnswerEventQuestions(eventId);
  const [values, setValues] = useState<Answers>({});
  const [problems, setProblems] = useState<string[]>([]);
  const [open, setOpen] = useState(false);

  if (!pending.data) {
    return pending.error ? (
      <View style={styles.box}>
        <Notice tone="danger">{t.failed}</Notice>
        <Button label={strings.common.retry} variant="secondary" onPress={() => void pending.refetch()} />
      </View>
    ) : null;
  }

  const questions = pending.data.map((q) => ({ ...q, id: q.question_id }));
  const required = questions.filter((q) => q.required).length;
  const saved = send.isSuccess ? <Notice tone="success">{t.saved}</Notice> : null;
  const refused = send.error ? <Notice tone="danger">{errorMessage(send.error)}</Notice> : null;
  // A refused send can be followed by a reload with nothing left to ask.
  if (!questions.length) return refused ?? saved;

  function onSend() {
    const read = readAnswers(questions, values, t.needed);
    const found =
      read.problems.length || Object.keys(read.answers).length ? read.problems : [t.empty];
    setProblems(found);
    if (found.length) return;
    send.mutate(read.answers, {
      onSuccess: () => {
        setValues({});
        setOpen(false);
      },
      // The host may have changed the questions since they were loaded.
      onError: () => void pending.refetch(),
    });
  }

  return (
    <View style={styles.box}>
      {saved}
      {required ? <Notice tone="warning">{t.asked(required)}</Notice> : null}
      {required || open ? (
        <>
          <RegisterQuestions
            title={t.title(questions.length)}
            questions={questions}
            values={values}
            onChange={(next) => {
              setValues(next);
              setProblems([]);
            }}
          />
          {problems.length ? <Notice tone="danger">{problems.join(' ')}</Notice> : null}
          {refused}
          <Button label={t.send} loading={send.isPending} onPress={onSend} />
        </>
      ) : (
        <Button label={t.optional(questions.length)} variant="secondary" onPress={() => setOpen(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: Spacing.three },
});
