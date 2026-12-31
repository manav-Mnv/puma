// Requests waiting for this person: the list on the left, the one being read on the right.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Ask, Empty, Fact, NotAllowed, Page, Panel, ui, useSaving } from './ui';
import { whenAll } from './when';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useReviewEvent } from '@/lib/api/events';
import { useDecide, usePortalAccess, useReviewQueue, type QueueItem } from '@/lib/api/portal';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.approvals;
const keyOf = (item: QueueItem) => `${item.kind}-${item.id}`;

export function OfficeApprovals() {
  const theme = useTheme();
  const access = usePortalAccess();
  const enabled = access.isReviewer && !access.needsDepartment && !access.scopeError;
  const queue = useReviewQueue(enabled);
  const decide = useDecide();
  const { busy, problem, setProblem, run } = useSaving();
  // "Answer this request" on an event page says which one to open.
  const { request } = useLocalSearchParams<{ request?: string }>();
  const [asked, setAsked] = useState<string>();
  const [chosen, setChosen] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // While the profile loads nothing is known yet.
  if (!access.role) {
    return (
      <Page title={t.title}>
        <SkeletonList rows={4} />
      </Page>
    );
  }
  if (!access.isReviewer) return <NotAllowed />;

  const requests = queue.data ?? [];
  if (request && request !== asked) {
    setAsked(request);
    setChosen(request);
  } else if (chosen === null && requests.length) {
    // Hold on to what is being read: a refetch must not put another request under the buttons.
    setChosen(keyOf(requests[0]));
  }
  const open = requests.find((r) => keyOf(r) === chosen);
  const gone = !!chosen && !!queue.data && !open && !busy && !queue.isFetching;
  const failed = access.scopeError ?? queue.error;
  const offline = enabled && queue.isPending && queue.fetchStatus === 'paused';

  const answer = (item: QueueItem, approve: boolean, note: string) =>
    run(async () => {
      await decide.mutateAsync({ kind: item.kind, id: item.id, approve, remarks: note });
      const approved = item.kind === 'event' ? t.approved : t.approvedClub;
      setDone(approve ? approved(item.title) : t.returned(item.title));
      setChosen(null);
    });

  return (
    <Page title={t.title}>
      {requests.length ? <ThemedText themeColor="textSecondary">{t.intro}</ThemedText> : null}
      {done ? (
        <View accessibilityLiveRegion="polite">
          <Notice tone="success">{done}</Notice>
        </View>
      ) : null}
      {access.needsDepartment ? <Notice tone="warning">{t.needsDepartment}</Notice> : null}
      {failed || offline ? (
        <>
          <Notice tone="danger">{offline ? strings.office.event.offline : errorMessage(failed)}</Notice>
          <Button
            label={strings.common.retry}
            variant="secondary"
            style={styles.left}
            onPress={() => void (access.scopeError ? access.refetchScopes() : queue.refetch())}
          />
        </>
      ) : null}
      {problem && !open ? <Notice tone="danger">{problem}</Notice> : null}
      {gone && !problem ? <Notice tone="warning">{t.gone}</Notice> : null}
      {enabled && queue.isPending && !offline ? <SkeletonList rows={4} /> : null}
      {queue.data && !requests.length ? <Empty title={t.done} body={t.doneBody} /> : null}
      {requests.length ? (
        <View style={styles.split}>
          <View style={styles.list} role="list">
            {requests.map((item) => {
              const current = item === open;
              return (
                <View key={keyOf(item)} role="listitem">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: busy }}
                    aria-current={current ? 'true' : undefined}
                    disabled={busy}
                    onPress={() => {
                      setChosen(keyOf(item));
                      setDone(null);
                      setProblem(null);
                    }}
                    style={({ pressed }) => [
                      styles.request,
                      { borderColor: current ? theme.text : theme.border },
                      current && { backgroundColor: theme.backgroundElement },
                      pressed && styles.pressed,
                    ]}>
                    <Badge badge={badgeFor(item.title)} size={46} onWhite />
                    <View style={ui.flex}>
                      <ThemedText style={ui.bold}>{item.title}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {t.made(item.kind === 'club' ? t.club : t.event, formatEventDate(item.created_at))}
                      </ThemedText>
                      {item.overdue ? <ThemedText type="smallBold">{t.overdue}</ThemedText> : null}
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>
          {/* A new key gives the next request an empty note. */}
          {open ? (
            <Detail
              key={keyOf(open)}
              item={open}
              busy={busy}
              problem={problem}
              onAnswer={(approve, note) => void answer(open, approve, note)}
              onCancel={() => setProblem(null)}
            />
          ) : null}
        </View>
      ) : null}
    </Page>
  );
}

type DetailProps = {
  item: QueueItem;
  busy: boolean;
  problem: string | null;
  onAnswer: (approve: boolean, note: string) => void;
  onCancel: () => void;
};

function Detail({ item, busy, problem, onAnswer, onCancel }: DetailProps) {
  const isEvent = item.kind === 'event';
  const event = useReviewEvent(item.id, isEvent);
  const [asking, setAsking] = useState(false);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');
  const [missing, setMissing] = useState(false);
  const e = event.data;
  // Nothing is answered before it could be read.
  const read = !isEvent || !!e;
  const offline = isEvent && event.isPending && event.fetchStatus === 'paused';
  const about = isEvent ? e?.description : item.detail;

  return (
    <View style={ui.flex}>
      <Panel>
        <ThemedText type="subtitle">{item.title}</ThemedText>
        {isEvent && !e ? (
          event.error || offline ? (
            <>
              <Notice tone="danger">{offline ? strings.office.event.offline : errorMessage(event.error)}</Notice>
              <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => void event.refetch()} />
            </>
          ) : (
            <SkeletonList rows={3} />
          )
        ) : null}
        {read ? (
          <>
            {about ? <ThemedText>{about}</ThemedText> : null}
            <View style={styles.facts}>
              {e ? (
                <>
                  <Fact label={strings.office.event.when}>{whenAll(e, e.days)}</Fact>
                  <Fact label={strings.office.event.where}>{e.venue || strings.office.event.noPlace}</Fact>
                  <Fact label={strings.office.event.host}>{e.organizer_name}</Fact>
                </>
              ) : null}
              <Fact label={t.from}>{item.requester_name ?? t.unknown}</Fact>
              <Fact label={t.department}>{item.department ?? t.noDepartment}</Fact>
              {e ? (
                <>
                  <Fact label={strings.office.event.seats}>{e.seat_limit ? String(e.seat_limit) : t.noLimit}</Fact>
                  <Fact label={t.questions}>
                    {e.questions.map((q) => (q.required ? q.label : t.optional(q.label))).join('\n') || t.noQuestions}
                  </Fact>
                </>
              ) : null}
            </View>
          </>
        ) : null}
        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        {!read ? null : writing ? (
          <View style={styles.note}>
            <TextField
              label={t.backTitle}
              hint={t.backHint}
              multiline
              numberOfLines={3}
              autoFocus
              maxLength={300}
              value={note}
              onChangeText={(next) => {
                setNote(next);
                setMissing(false);
              }}
            />
            {missing ? <Notice tone="danger">{t.needNote}</Notice> : null}
            <View style={ui.wrap}>
              <Button label={t.backSend} loading={busy} onPress={() => (note.trim() ? onAnswer(false, note.trim()) : setMissing(true))} />
              <Button
                label={strings.office.team.cancel}
                variant="plain"
                disabled={busy}
                onPress={() => {
                  setWriting(false);
                  onCancel();
                }}
              />
            </View>
          </View>
        ) : asking ? (
          <Ask
            text={isEvent ? t.ask(item.title) : t.askClub(item.title)}
            reason={t.approveNote}
            yes={t.yes}
            busy={busy}
            onYes={(why) => onAnswer(true, why)}
            onNo={() => {
              setAsking(false);
              onCancel();
            }}
          />
        ) : (
          <View style={ui.wrap}>
            <Button label={t.approve} icon="check" onPress={() => setAsking(true)} />
            <Button label={t.back} variant="secondary" onPress={() => setWriting(true)} />
          </View>
        )}
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: 28 },
  list: { width: 330, gap: 12 },
  request: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 2, borderRadius: Radius.control, padding: 14, minHeight: 84 },
  pressed: { opacity: 0.7 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  note: { gap: 14 },
  left: { alignSelf: 'flex-start' },
});
