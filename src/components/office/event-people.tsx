// Who registered for one event. Organisers and scope admins get contacts and answers; coordinators do not.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Fact, Line, Meter, Panel, ui } from './ui';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useEventDayCounts, useEventDays } from '@/lib/api/days';
import { useEventRoster, type FeedEvent } from '@/lib/api/events';
import { isAuthOrPermissionError } from '@/lib/api/private-query';
import {
  useEventRegistrations,
  useExportEventRegistrations,
  type EventQuestion,
  type RegistrationRow,
  type useEventQuestions,
} from '@/lib/api/questions';
import { shareCsv, toCsv } from '@/lib/csv';
import { toIstParts } from '@/lib/datetime';
import { askGoogle, createSheet, loadGoogle, openInNewTab, SheetError } from '@/lib/google-sheets';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.event;
const PAGE = 50;
type Questions = ReturnType<typeof useEventQuestions>;
type Props = { event: FeedEvent; full: boolean; questions: Questions };

export function People({ event: e, full, questions }: Props) {
  const [begun] = useState(() => Date.parse(e.starts_at!) <= Date.now());
  const waiting = e.waiting_count ?? 0;
  return (
    <View style={styles.people}>
      <View style={styles.count}>
        <ThemedText type="heading">{strings.office.seats(e.registered_count ?? 0, e.seat_limit)}</ThemedText>
        {waiting ? <ThemedText themeColor="textSecondary">{t.waitingCount(waiting)}</ThemedText> : null}
      </View>
      {e.seat_limit ? <Meter part={e.registered_count ?? 0} whole={e.seat_limit} /> : null}
      {begun ? <DayCounts eventId={e.id!} /> : null}
      {full ? <FullList event={e} begun={begun} questions={questions} /> : <LimitedList eventId={e.id!} />}
    </View>
  );
}

function DayCounts({ eventId }: { eventId: string }) {
  const counts = useEventDayCounts(eventId);
  if (counts.data === undefined) {
    if (!counts.error) return null;
    return <Failed error={counts.error} text={t.countsFailed} onRetry={() => void counts.refetch()} />;
  }
  return (
    <View style={ui.wrap}>
      {counts.data.map((d) => (
        <ThemedText key={d.day_id} style={ui.medium}>
          {t.dayCame(d.day_no, d.checked_in)}
        </ThemedText>
      ))}
    </View>
  );
}

/** A refusal is final, so only other failures offer to try again. */
function Failed({ error, text, onRetry }: { error: unknown; text?: string; onRetry: () => void }) {
  if (isAuthOrPermissionError(error)) return <Notice tone="danger">{t.refused}</Notice>;
  return (
    <>
      <Notice tone="danger">{text ?? errorMessage(error)}</Notice>
      <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={onRetry} />
    </>
  );
}

type Read<T> = { data: T[] | undefined; error: unknown; fetchStatus: string; refetch: () => unknown };

/** Loading, offline and failure for one read of a list; otherwise its rows. */
function Loaded<T>({ read, children }: { read: Read<T>; children: (rows: T[]) => ReactNode }) {
  if (read.data !== undefined) return children(read.data);
  if (read.error) return <Failed error={read.error} onRetry={() => void read.refetch()} />;
  if (read.fetchStatus === 'paused') return <Notice tone="danger">{t.offline}</Notice>;
  return <SkeletonList />;
}

function Search({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <View style={styles.search}>
      <TextField label={t.find} hideLabel icon="search" placeholder={t.find} value={value} onChangeText={onChange} />
    </View>
  );
}

function FullList({ event: e, begun, questions }: { event: FeedEvent; begun: boolean; questions: Questions }) {
  const id = e.id!;
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  // A new search starts again from one page.
  const [paging, setPaging] = useState({ term: '', pages: 1 });
  const pages = paging.term === term ? paging.pages : 1;
  const [open, setOpen] = useState<string | null>(null);
  const days = useEventDays(id).data?.length ?? 1;
  const first = useEventRegistrations(id, { search: term, limit: PAGE, offset: 0 });
  const total = first.data?.[0]?.total ?? 0;
  const list = { eventId: id, term, begun, days, questions: questions.data, open, onOpen: setOpen };

  return (
    <>
      {(e.registered_count ?? 0) + (e.waiting_count ?? 0) > 0 ? <Download eventId={id} title={e.title!} questions={questions} /> : null}
      <Search value={search} onChange={setSearch} />
      <Loaded read={first}>
        {(rows) =>
          rows.length ? (
            <View role="list">
              {rows.map((p) => (
                <Person key={p.user_id} person={p} {...list} />
              ))}
              {Array.from({ length: pages - 1 }, (_, i) => (
                <MorePeople key={`${term}-${i}`} offset={(i + 1) * PAGE} {...list} />
              ))}
            </View>
          ) : (
            <ThemedText>{term ? t.noMatch : t.nobody}</ThemedText>
          )
        }
      </Loaded>
      {total > pages * PAGE ? (
        <Button label={t.more} variant="secondary" style={styles.left} onPress={() => setPaging({ term, pages: pages + 1 })} />
      ) : null}
    </>
  );
}

type ListProps = {
  begun: boolean;
  days: number;
  questions: EventQuestion[] | undefined;
  open: string | null;
  onOpen: (id: string | null) => void;
};

function MorePeople({ eventId, term, offset, ...rest }: ListProps & { eventId: string; term: string; offset: number }) {
  const page = useEventRegistrations(eventId, { search: term, limit: PAGE, offset });
  return (
    <Loaded read={page}>
      {(rows) => rows.map((p) => <Person key={p.user_id} person={p} {...rest} />)}
    </Loaded>
  );
}

function Person({ person: p, begun, days, questions, open, onOpen }: ListProps & { person: RegistrationRow }) {
  const shown = open === p.user_id;
  const name = p.full_name ?? t.noName;
  const came = p.days_attended.length;
  return (
    <View role="listitem">
      <Line>
        <ThemedText style={[ui.flex, ui.medium]}>{name}</ThemedText>
        <ThemedText style={styles.number} themeColor="textSecondary">
          {p.student_id}
        </ThemedText>
        <ThemedText style={styles.state}>
          {p.status === 'waiting' ? t.onWaiting : begun && came ? (days > 1 ? t.cameDays(came, days) : t.came) : ''}
        </ThemedText>
        <Button
          label={shown ? t.hide : t.details}
          accessibilityLabel={shown ? t.hideFor(name) : t.detailsFor(name)}
          aria-expanded={shown}
          variant="plain"
          onPress={() => onOpen(shown ? null : p.user_id)}
        />
      </Line>
      {shown ? <Details person={p} questions={questions} /> : null}
    </View>
  );
}

const residenceOf = (p: RegistrationRow) =>
  p.residence === 'hosteller' ? strings.onboarding.hosteller : p.residence === 'day_scholar' ? strings.onboarding.dayScholar : '';

function answerText(value: RegistrationRow['answers'][string] | undefined): string {
  if (value === undefined) return '';
  if (typeof value === 'boolean') return value ? t.yes : t.no;
  return Array.isArray(value) ? value.join('; ') : value;
}

/**
 * The questions as columns or facts. A removed question's words are not readable
 * from the app, so its answers are numbered instead of lost.
 */
function questionColumns(
  questions: EventQuestion[],
  people: RegistrationRow[],
  removedLabel: (i: number) => string = t.removedQuestion,
) {
  const known = new Set(questions.map((q) => q.id));
  const removed = [...new Set(people.flatMap((p) => Object.keys(p.answers)))].filter((id) => !known.has(id));
  return [
    ...questions.filter((q) => !q.archived_at || people.some((p) => q.id! in p.answers)).map((q) => ({ id: q.id!, label: q.label })),
    ...removed.map((id, i) => ({ id, label: removedLabel(i + 1) })),
  ];
}

function Details({ person: p, questions }: { person: RegistrationRow; questions: EventQuestion[] | undefined }) {
  return (
    <View style={styles.details}>
      <Panel>
        <View style={styles.facts}>
          <Fact label={t.phone}>{p.phone || t.notGiven}</Fact>
          <Fact label={t.study}>{p.programme ? t.studies(p.programme, p.semester) : t.notGiven}</Fact>
          <Fact label={t.lives}>{residenceOf(p) || t.notGiven}</Fact>
          <Fact label={t.department}>{p.department || t.notGiven}</Fact>
          <Fact label={t.institute}>{p.institute || t.notGiven}</Fact>
          {p.is_guest ? <Fact label={t.college}>{p.college || t.notGiven}</Fact> : null}
          {questions
            ? // One person's removed answers cannot be numbered as the file numbers them.
              questionColumns(questions, [p], () => t.removedQuestionShown).map((q) => (
                <Fact key={q.id} label={q.label}>
                  {answerText(p.answers[q.id]) || t.noAnswer}
                </Fact>
              ))
            : null}
        </View>
      </Panel>
    </View>
  );
}

/** "2026-11-05 17:00" in India time, which Excel can sort. */
function dayAndTime(iso: string) {
  const { date, time } = toIstParts(iso);
  return `${date} ${time}`;
}

/** The Sheet starts with these, then the other columns in the file's order. */
function sheetOrder(row: Record<string, unknown>) {
  const c = t.columns;
  const first = [c.registeredOn, c.status, c.name, c.number, c.semester, c.programme, c.department, c.batch, c.institute, c.days];
  // A repeated key keeps its first place.
  return { ...Object.fromEntries(first.map((key) => [key, row[key]])), ...row };
}

/** One row per person with a column per question; repeated labels are numbered. */
function exportRows(people: RegistrationRow[], questions: EventQuestion[], sheet?: { phones: boolean }) {
  const c = t.columns;
  const seen = new Map<string, number>();
  const asked = questionColumns(questions, people).map((q) => {
    const header = c.question(q.label);
    const times = (seen.get(header) ?? 0) + 1;
    seen.set(header, times);
    return { id: q.id, header: times > 1 ? `${header} (${times})` : header };
  });
  // A Sheet reads like a form's responses, earliest first. Columns are numbered before this, as in the file.
  const listed = sheet ? [...people].sort((a, b) => Date.parse(a.registered_at) - Date.parse(b.registered_at)) : people;
  const rows = listed.map((p) => ({
    [c.name]: p.full_name,
    [c.number]: p.student_id,
    [c.status]: p.status === 'waiting' ? c.onWaiting : c.registered,
    [c.registeredOn]: dayAndTime(p.registered_at),
    ...(!sheet || sheet.phones ? { [c.phone]: p.phone } : {}),
    [c.programme]: p.programme,
    [c.batch]: p.batch,
    [c.semester]: p.semester,
    [c.lives]: residenceOf(p),
    [c.department]: p.department,
    [c.institute]: p.institute,
    [c.guest]: p.is_guest ? t.yes : t.no,
    [c.college]: p.college,
    [c.days]: p.days_attended.join(', '),
    ...Object.fromEntries(asked.map((q) => [q.header, answerText(p.answers[q.id])])),
  }));
  return sheet ? rows.map(sheetOrder) : rows;
}

/** The database logs every export, so it runs only when a button is pressed. */
function Download({ eventId, title, questions }: { eventId: string; title: string; questions: Questions }) {
  const exporter = useExportEventRegistrations(eventId);
  const running = useRef(false);
  const [busy, setBusy] = useState<'file' | 'sheet' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ url: string; opened: boolean } | null>(null);
  const [googleLoaded, setGoogleLoaded] = useState(false);
  const [phones, setPhones] = useState(false);
  const web = Platform.OS === 'web';
  // Google's script has to be there before the press, or the browser blocks its window.
  // A failed load still enables the button: the press says so and tries again.
  useEffect(() => {
    if (web)
      loadGoogle()
        .catch(() => {})
        .finally(() => setGoogleLoaded(true));
  }, [web]);

  /** The rows both buttons use, or nothing when there is nobody. */
  async function fetchRows(forSheet?: { phones: boolean }) {
    const people = await exporter.mutateAsync();
    if (!people.length) {
      setProblem(t.downloadEmpty);
      return null;
    }
    // A question may have been added since the page opened.
    const fresh = await questions.refetch();
    if (fresh.isError || !fresh.data) throw fresh.error;
    return exportRows(people, fresh.data, forSheet);
  }

  async function once(kind: 'file' | 'sheet', work: () => Promise<void>, failed: string) {
    if (running.current || !questions.data) return;
    running.current = true;
    setBusy(kind);
    setProblem(null);
    setSheet(null);
    try {
      await work();
    } catch (error) {
      // Google's problems come first: a permission refused at Google is not a refusal by EDGE.
      if (error instanceof SheetError) setProblem(t.sheetProblem[error.problem]);
      else setProblem(isAuthOrPermissionError(error) ? t.refused : failed);
    } finally {
      running.current = false;
      setBusy(null);
    }
  }

  const download = () =>
    once(
      'file',
      async () => {
        const rows = await fetchRows();
        if (rows) await shareCsv(`edge-people-${eventId.slice(0, 8)}.csv`, toCsv(rows));
      },
      t.downloadFailed,
    );

  const toSheet = () =>
    once(
      'sheet',
      async () => {
        // First, with no wait before it: the browser opens Google's window only straight from the press.
        const token = await askGoogle();
        const rows = await fetchRows({ phones });
        if (!rows) return;
        const url = await createSheet(token, t.sheetTitle(title, toIstParts(new Date().toISOString()).date), rows);
        setSheet({ url, opened: openInNewTab(url) });
      },
      t.sheetProblem.failed,
    );

  return (
    <>
      <View style={ui.wrap}>
        <Button
          label={t.download}
          icon="download"
          variant="secondary"
          loading={busy === 'file'}
          disabled={!questions.data || busy === 'sheet'}
          onPress={() => void download()}
        />
        {web ? (
          <Button
            label={t.sheet}
            variant="secondary"
            loading={busy === 'sheet'}
            disabled={!questions.data || !googleLoaded || busy === 'file'}
            onPress={() => void toSheet()}
          />
        ) : null}
      </View>
      {web ? (
        <Checkbox
          label={t.sheetPhones}
          checked={phones}
          // The sheet being made already has its choice, so the tick must not move until it is done.
          onChange={(next) => (running.current ? undefined : setPhones(next))}
        />
      ) : null}
      {/* Without the questions the file would have no answer columns. */}
      {questions.error && !questions.data ? <Failed error={questions.error} onRetry={() => void questions.refetch()} /> : null}
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {sheet ? (
        <>
          <Notice tone="success">{sheet.opened ? t.sheetReady : t.sheetBlocked}</Notice>
          {/* A fresh press is allowed to open a tab even when the first one was blocked. */}
          <Button label={t.sheetOpen} variant="secondary" style={styles.left} onPress={() => openInNewTab(sheet.url)} />
        </>
      ) : null}
    </>
  );
}

/** The database gives coordinators the whole short list at once, so search and paging happen here. */
function LimitedList({ eventId }: { eventId: string }) {
  const roster = useEventRoster(eventId);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const term = search.trim().toLowerCase();
  return (
    <>
      <ThemedText themeColor="textSecondary">{t.limited}</ThemedText>
      <Search
        value={search}
        onChange={(next) => {
          setSearch(next);
          setLimit(PAGE);
        }}
      />
      <Loaded read={roster}>
        {(rows) => {
          const found = rows.filter((p) => !term || `${p.full_name} ${p.student_id}`.toLowerCase().includes(term));
          if (!found.length) return <ThemedText>{term ? t.noMatch : t.nobody}</ThemedText>;
          return (
            <>
              <View role="list">
                {found.slice(0, limit).map((p, i) => (
                  <View key={p.student_id ?? i} role="listitem">
                    <Line>
                      <ThemedText style={[ui.flex, ui.medium]}>{p.full_name ?? t.noName}</ThemedText>
                      <ThemedText style={styles.number} themeColor="textSecondary">
                        {p.student_id}
                      </ThemedText>
                      <ThemedText style={styles.state}>{p.checked_in_at ? t.came : ''}</ThemedText>
                    </Line>
                  </View>
                ))}
              </View>
              {found.length > limit ? (
                <Button label={t.more} variant="secondary" style={styles.left} onPress={() => setLimit(limit + PAGE)} />
              ) : null}
            </>
          );
        }}
      </Loaded>
    </>
  );
}

const styles = StyleSheet.create({
  people: { gap: 16 },
  left: { alignSelf: 'flex-start' },
  count: { flexDirection: 'row', alignItems: 'baseline', gap: 14 },
  search: { maxWidth: 460, width: '100%' },
  number: { width: 150 },
  state: { width: 170 },
  details: { paddingVertical: 14 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
});
