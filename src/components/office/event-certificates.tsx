// Who gets a certificate for one event. Organisers decide; area admins only look (the database checks again).
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Ask, Empty, Fact, Line, ui, useSaving } from './ui';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { useNow } from '@/hooks/use-now';
import { useCompleteEvent } from '@/lib/api/certificates';
import {
  useCertificateList,
  useEventDays,
  useSetCertificateDecision,
  useSetCertificateRule,
  type CertificateDecision,
} from '@/lib/api/days';
import type { FeedEvent } from '@/lib/api/events';
import { isAuthOrPermissionError } from '@/lib/api/private-query';
import { formatDateTime } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.certificates;
const PAGE = 12;
const MORE = 24;
type Row = NonNullable<ReturnType<typeof useCertificateList>['data']>[number];

/** A certificate that exists, or one the rule or an organiser's choice will give. */
const gets = (p: Row) => !!p.serial || p.decision === 'give' || (p.qualifies && p.decision !== 'withhold');

export function Certificates({ event: e, runs }: { event: FeedEvent; runs: boolean }) {
  const id = e.id!;
  const list = useCertificateList(id);
  const days = useEventDays(id);

  if (list.data === undefined || days.data === undefined) {
    const reads = [list, days];
    const error = reads.find((r) => r.error && r.data === undefined)?.error;
    const retry = () => reads.forEach((r) => void r.refetch());
    if (error && isAuthOrPermissionError(error)) return <Notice tone="danger">{strings.office.event.refused}</Notice>;
    if (!error && !reads.some((r) => r.data === undefined && r.fetchStatus === 'paused')) return <SkeletonList />;
    return (
      <>
        <Notice tone="danger">{error ? errorMessage(error) : strings.office.event.offline}</Notice>
        <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={retry} />
      </>
    );
  }
  return <Loaded event={e} runs={runs} rows={list.data} days={days.data} refresh={list.refetch} />;
}

/** Reads the list again; other phones may have checked people in since. */
type Refresh = () => Promise<{ error: Error | null }>;
type LoadedProps = { event: FeedEvent; runs: boolean; rows: Row[]; days: { starts_at: string }[]; refresh: Refresh };

function Loaded({ event: e, runs, rows, days, refresh }: LoadedProps) {
  const id = e.id!;
  const now = useNow();
  const [filter, setFilter] = useState<'all' | 'without'>('all');
  const [limit, setLimit] = useState(PAGE);
  const [done, setDone] = useState<string | null>(null);

  const finished = e.status === 'completed';
  const cancelled = e.status === 'cancelled';
  const many = days.length || 1;
  const min = e.cert_min_days ?? 1;
  // The server's rule: published, and the last day has started.
  const lastStart = Math.max(Date.parse(e.starts_at!), ...days.map((d) => Date.parse(d.starts_at)));
  const started = now >= lastStart;
  const total = rows.filter(finished ? (p) => !!p.serial : gets).length;
  const shown = filter === 'all' ? rows : rows.filter((p) => !gets(p));

  return (
    <View style={styles.block}>
      {runs && !finished && !cancelled && many > 1 ? (
        <Rule eventId={id} days={many} min={min} />
      ) : (
        <View style={ui.wrap}>
          <Fact label={t.rule}>{t.ruleText(min, many)}</Fact>
        </View>
      )}
      {done ? <Notice tone="success">{done}</Notice> : null}
      {cancelled ? <Notice>{t.cancelled}</Notice> : null}
      {e.status === 'published' && !started ? (
        <ThemedText themeColor="textSecondary">{t.later(formatDateTime(new Date(lastStart).toISOString()))}</ThemedText>
      ) : null}
      {!finished && !cancelled && e.status !== 'published' ? (
        <ThemedText themeColor="textSecondary">{t.notPublished}</ThemedText>
      ) : null}
      <View style={ui.row}>
        <ThemedText type="subtitle" style={ui.flex}>
          {finished ? t.given(total) : t.count(total)}
        </ThemedText>
      </View>
      {runs && e.status === 'published' && started ? (
        <Finish eventId={id} count={total} early={now < Date.parse(e.ends_at!)} refresh={refresh} onDone={setDone} />
      ) : null}
      {rows.length ? (
        <>
          <ChipGroup
            label={t.show}
            hideLabel
            options={[
              { value: 'all' as const, label: t.all },
              { value: 'without' as const, label: t.without },
            ]}
            value={filter}
            onChange={(next) => {
              setFilter(next);
              setLimit(PAGE);
            }}
          />
          <View role="list">
            {shown.slice(0, limit).map((p) => (
              <Person key={p.user_id} eventId={id} person={p} days={many} finished={finished} change={runs && !cancelled} />
            ))}
          </View>
          {shown.length ? null : <ThemedText>{t.allHave}</ThemedText>}
          {shown.length > limit ? (
            <Button label={t.more} variant="secondary" style={styles.left} onPress={() => setLimit(limit + MORE)} />
          ) : null}
        </>
      ) : (
        <Empty title={t.nobody} body={t.nobodyBody} />
      )}
    </View>
  );
}

function Rule({ eventId, days, min }: { eventId: string; days: number; min: number }) {
  const setter = useSetCertificateRule(eventId);
  const { problem, run } = useSaving();
  const [saved, setSaved] = useState(false);
  const change = (next: number) => {
    if (next === min) return;
    setSaved(false);
    void run(async () => {
      await setter.mutateAsync(next);
      setSaved(true);
    });
  };
  return (
    <View style={styles.rule}>
      <ChipGroup
        label={t.ruleLabel}
        options={Array.from({ length: days }, (_, i) => ({ value: i + 1, label: t.dayCount(i + 1) }))}
        value={min}
        onChange={change}
      />
      {saved ? <Notice tone="success">{t.ruleSaved}</Notice> : null}
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
    </View>
  );
}

type FinishProps = { eventId: string; count: number; early: boolean; refresh: Refresh; onDone: (text: string) => void };

function Finish({ eventId, count, early, refresh, onDone }: FinishProps) {
  const completer = useCompleteEvent(eventId);
  const { busy, problem, run } = useSaving();
  const [asking, setAsking] = useState(false);
  const finish = () =>
    run(async () => {
      const { issued, total } = await completer.mutateAsync();
      setAsking(false);
      onDone(strings.complete.done(issued, total));
    });
  /** Finishing is final, so the question must show the newest number. */
  const ask = () =>
    run(async () => {
      const { error } = await refresh();
      if (error) throw error;
      setAsking(true);
    });
  return (
    <View style={styles.rule}>
      {asking ? (
        <Ask
          text={early ? `${t.early} ${t.finishAsk(count)}` : t.finishAsk(count)}
          yes={t.finishYes}
          busy={busy}
          onYes={() => void finish()}
          onNo={() => setAsking(false)}
        />
      ) : (
        <Button
          label={t.finish}
          style={styles.left}
          loading={busy}
          onPress={() => void ask()}
        />
      )}
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
    </View>
  );
}

type PersonProps = { eventId: string; person: Row; days: number; finished: boolean; change: boolean };

function Person({ eventId, person: p, days, finished, change }: PersonProps) {
  const setter = useSetCertificateDecision(eventId);
  const { busy, problem, setProblem, run } = useSaving();
  const [asking, setAsking] = useState<CertificateDecision | null>(null);
  const name = p.full_name ?? strings.office.event.noName;

  const result = p.serial
    ? t.issued
    : p.decision === 'withhold'
      ? t.held
      : p.decision === 'give'
        ? t.byHand
        : p.qualifies
          ? t.gets
          : t.few;
  // A certificate that is out cannot be changed.
  const next: CertificateDecision | null = !change || p.serial ? null : p.decision ? 'clear' : p.qualifies ? 'withhold' : 'give';
  /** On a finished event, lifting a hold hands the certificate out at once. */
  const undoGives = finished && p.decision === 'withhold' && p.qualifies;

  const save = (decision: CertificateDecision, reason?: string) => {
    if (decision !== 'clear' && (reason?.length ?? 0) < 3) return setProblem(errorMessage(new Error('reason_required')));
    void run(async () => {
      await setter.mutateAsync({ userId: p.user_id, decision, reason });
      setAsking(null);
    });
  };
  const start = () => {
    setProblem(null);
    if (next === 'clear' && !undoGives) return save('clear');
    setAsking(next);
  };

  const label = next === 'clear' ? t.undo : next === 'withhold' ? t.hold : t.give;
  const spoken = next === 'clear' ? t.undoFor(name) : next === 'withhold' ? t.holdFor(name) : t.giveFor(name);

  return (
    <View role="listitem">
      <Line>
        <View style={ui.flex}>
          <ThemedText style={ui.medium}>{name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {p.student_id}
          </ThemedText>
        </View>
        <ThemedText style={styles.days}>{strings.office.event.cameDays(p.days_attended, days)}</ThemedText>
        <View style={styles.result}>
          <ThemedText style={ui.medium}>{result}</ThemedText>
          {p.reason ? (
            <ThemedText type="small" themeColor="textSecondary">
              {p.reason}
            </ThemedText>
          ) : null}
        </View>
        {change ? (
          <View style={styles.action}>
            {next ? (
              <Button
                label={label}
                accessibilityLabel={spoken}
                variant="secondary"
                disabled={busy}
                loading={busy && !asking}
                onPress={start}
              />
            ) : null}
          </View>
        ) : null}
      </Line>
      {asking && asking === next ? (
        asking === 'clear' ? (
          <Ask text={t.undoNow(name)} yes={t.yesGive} busy={busy} onYes={() => save('clear')} onNo={() => setAsking(null)} />
        ) : (
          <Ask
            text={asking === 'withhold' ? t.holdFor(name) : finished ? `${t.giveFor(name)} ${t.giveNow}` : t.giveFor(name)}
            yes={asking === 'withhold' ? t.yesHold : t.yesGive}
            busy={busy}
            reason={t.reason}
            onYes={(why) => save(asking, why)}
            onNo={() => setAsking(null)}
          />
        )
      ) : null}
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 16 },
  rule: { gap: 8 },
  left: { alignSelf: 'flex-start' },
  days: { width: 160 },
  result: { width: 170 },
  action: { width: 180, alignItems: 'flex-start' },
});
