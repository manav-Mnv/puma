// Where the people who run an event write its agenda, speakers, questions and contact.
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from './button';
import { Checkbox } from './checkbox';
import { ChipGroup } from './chip-group';
import { TimeField } from './date-time-field';
import { Ask, useSaving } from './office/ui';
import { Notice, SectionTitle } from './screen';
import { SkeletonList } from './skeleton';
import { TextField } from './text-field';
import { ThemedText } from './themed-text';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useEventDays } from '@/lib/api/days';
import {
  useAgenda,
  useContact,
  useContactPhone,
  useFaqs,
  useSetAgenda,
  useSetContact,
  useSetFaqs,
  useSetSpeakers,
  useSpeakers,
  type EventAgendaItem,
} from '@/lib/api/event-page';
import { strings } from '@/lib/strings';
import { isValidPhone, normalizePhone } from '@/lib/validation/student-id';

const t = strings.pageEditor;

type Loading = { data: unknown; isFetchedAfterMount: boolean; isError: boolean; refetch: () => unknown };

/**
 * A form must start from what the database has now: saving replaces the whole list,
 * so an old or missing copy would remove someone else's rows.
 */
function Waiting({ queries }: { queries: Loading[] }) {
  if (!queries.some((query) => query.isError)) return <SkeletonList rows={2} />;
  return (
    <>
      <Notice tone="danger">{t.failed}</Notice>
      <Button
        label={strings.common.retry}
        variant="secondary"
        onPress={() => queries.forEach((query) => void query.refetch())}
      />
    </>
  );
}

// A failed read still counts as "fetched", with the old copy still there: that one is not good enough.
const ready = (query: Loading) => query.data !== undefined && query.isFetchedAfterMount && !query.isError;

/** What a form starts from, taken once: later reads, failed or not, never swap the form away. */
function useStart<T>(loaded: boolean, value: () => T) {
  const [start, setStart] = useState<{ value: T }>();
  if (!start && loaded) setStart({ value: value() });
  return start;
}

type Field = {
  name: string;
  label: string;
  max?: number;
  min?: number;
  multiline?: boolean;
  time?: boolean;
  /** A choice instead of typing; with one option there is nothing to ask. */
  options?: { value: string; label: string }[];
  /** What a new row starts with. */
  preset?: string;
};
type Row = { key: string; id?: string; values: Record<string, string> };

type Saved = { id: string } & Record<string, unknown>;

function toRows(items: Saved[], fields: Field[]): Row[] {
  return items.map((item) => ({
    key: item.id,
    id: item.id,
    values: Object.fromEntries(fields.map((field) => [field.name, String(item[field.name] ?? '')])),
  }));
}

const written = (rows: Row[]) => JSON.stringify(rows.map((row) => [row.id, row.values]));

/** One list saved whole. `save` returns the rows as the database now has them. */
function ListForm({
  title,
  hint,
  fields,
  limit,
  itemName,
  addLabel,
  saveLabel,
  initial,
  latest,
  save,
  check,
}: {
  title: string;
  hint: string;
  fields: Field[];
  limit: number;
  itemName: (n: number) => string;
  addLabel: string;
  saveLabel: string;
  initial: Saved[];
  /** The list as it is in the database now: someone else may have changed it. */
  latest: () => Promise<Saved[]>;
  /** Why a row can't be saved, if it can't. */
  check?: (values: Record<string, string>) => string | null;
  save: (items: ({ id?: string } & Record<string, string | undefined | null>)[]) => Promise<Saved[]>;
}) {
  const theme = useTheme();
  const [rows, setRows] = useState(() => toRows(initial, fields));
  const [saved, setSaved] = useState(() => written(rows));
  const [done, setDone] = useState(false);
  const [newer, setNewer] = useState<Row[] | null>(null);
  const added = useRef(0);
  const saving = useSaving();
  const changed = written(rows) !== saved;
  const complete = rows.every(
    (row) => !check?.(row.values) && fields.every((field) => row.values[field.name].trim().length >= (field.min ?? 0)),
  );

  function change(next: Row[]) {
    setRows(next);
    setDone(false);
    saving.setProblem(null);
  }

  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        {hint}
      </ThemedText>
      {rows.map((row, index) => (
        <View key={row.key} style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="smallBold">{itemName(index + 1)}</ThemedText>
          {fields.map((field) => {
            const value = row.values[field.name];
            const write = (text: string) => {
              if (saving.busy) return;
              change(rows.map((r) => (r.key === row.key ? { ...r, values: { ...r.values, [field.name]: text } } : r)));
            };
            if (field.options) {
              return field.options.length > 1 ? (
                <ChipGroup key={field.name} label={field.label} options={field.options} value={value} onChange={write} />
              ) : null;
            }
            if (field.time) {
              return (
                <View key={field.name} style={styles.section}>
                  <TimeField label={field.label} value={value} onChange={write} />
                  {!field.min && value ? (
                    <Button label={t.clearEnd} variant="plain" disabled={saving.busy} onPress={() => write('')} />
                  ) : null}
                </View>
              );
            }
            return (
              <TextField
                key={field.name}
                label={field.label}
                value={value}
                maxLength={field.max}
                editable={!saving.busy}
                multiline={field.multiline}
                style={field.multiline ? styles.multiline : undefined}
                onChangeText={write}
              />
            );
          })}
          {check?.(row.values) ? <Notice tone="danger">{check(row.values)}</Notice> : null}
          <Button
            label={t.removeNamed(itemName(index + 1))}
            variant="plain"
            disabled={saving.busy}
            onPress={() => change(rows.filter((r) => r.key !== row.key))}
          />
        </View>
      ))}
      <Button
        label={addLabel}
        icon="plus"
        variant="secondary"
        disabled={rows.length >= limit || saving.busy}
        onPress={() => {
          added.current += 1;
          const values = Object.fromEntries(fields.map((field) => [field.name, field.preset ?? '']));
          change([...rows, { key: `new-${added.current}`, values }]);
        }}
      />
      {saving.problem ? <Notice tone="danger">{saving.problem}</Notice> : null}
      {done ? <Notice tone="success">{t.saved}</Notice> : null}
      {newer ? (
        <>
          <Notice tone="danger">{t.changedElsewhere}</Notice>
          <Button
            label={t.loadLatest}
            variant="secondary"
            onPress={() => {
              change(newer);
              setSaved(written(newer));
              setNewer(null);
            }}
          />
        </>
      ) : null}
      <Button
        label={saveLabel}
        loading={saving.busy}
        disabled={!changed || !complete}
        onPress={() =>
          void saving.run(async () => {
            const now = toRows(await latest(), fields);
            if (written(now) !== saved) {
              setNewer(now);
              return;
            }
            setNewer(null);
            const items = rows.map((row) => ({
              id: row.id,
              ...Object.fromEntries(fields.map((field) => [field.name, row.values[field.name].trim() || null])),
            }));
            const next = toRows(await save(items), fields);
            setRows(next);
            setSaved(written(next));
            setDone(true);
          })
        }
      />
    </View>
  );
}

const SPEAKER_FIELDS: Field[] = [
  { name: 'name', label: t.speakerName, max: 120, min: 2 },
  { name: 'designation', label: t.designation, max: 120 },
  { name: 'topic', label: t.topic, max: 200 },
];
const FAQ_FIELDS: Field[] = [
  { name: 'question', label: t.question, max: 300, min: 2 },
  { name: 'answer', label: t.answer, max: 2000, min: 1, multiline: true },
];

const inOrder = <T extends { position: number }>(items: T[]) => [...items].sort((a, b) => a.position - b.position);

type Days = { id: number; day_no: number }[];

/** Agenda rows as the form holds them, in the order the database gives them back. */
function asRows(items: EventAgendaItem[], days: Days) {
  const dayNo = new Map(days.map((day) => [day.id, day.day_no]));
  return items
    .map((item) => ({
      id: item.id,
      position: item.position,
      day_no: dayNo.get(item.event_day_id) ?? 1,
      start_time: item.start_time.slice(0, 5),
      end_time: item.end_time?.slice(0, 5) ?? '',
      title: item.title,
      room: item.room ?? '',
    }))
    .sort((a, b) => a.day_no - b.day_no || a.start_time.localeCompare(b.start_time) || a.position - b.position);
}

const endTooSoon = (values: Record<string, string>) =>
  values.end_time && values.end_time <= values.start_time ? t.endBeforeStart : null;

function Agenda({ eventId }: { eventId: string }) {
  const agenda = useAgenda(eventId);
  const days = useEventDays(eventId);
  const set = useSetAgenda(eventId);
  // The days as last read for a save: one may have been added since the form opened.
  const readDays = useRef<Days | null>(null);
  const start = useStart(ready(agenda) && ready(days), () => ({
    items: asRows(agenda.data ?? [], days.data ?? []),
    days: days.data ?? [],
  }));
  if (!start) return <Waiting queries={[agenda, days]} />;
  const current = days.data ?? start.value.days;
  const fields: Field[] = [
    {
      name: 'day_no',
      label: t.day,
      options: current.map((day) => ({ value: String(day.day_no), label: strings.events.days.day(day.day_no, null) })),
      preset: String(current[0]?.day_no ?? 1),
    },
    { name: 'start_time', label: t.start, time: true, min: 5 },
    { name: 'end_time', label: t.end, time: true },
    { name: 'title', label: t.what, max: 200, min: 2 },
    { name: 'room', label: t.room, max: 120 },
  ];
  return (
    <ListForm
      title={t.agenda}
      hint={t.agendaHint}
      fields={fields}
      limit={100}
      itemName={t.agendaItem}
      addLabel={t.addAgenda}
      saveLabel={t.saveAgenda}
      initial={start.value.items}
      check={endTooSoon}
      latest={async () => {
        const [items, now] = await Promise.all([
          agenda.refetch({ throwOnError: true }),
          days.refetch({ throwOnError: true }),
        ]);
        readDays.current = now.data ?? [];
        return asRows(items.data ?? [], readDays.current);
      }}
      save={async (items) =>
        asRows(
          await set.mutateAsync(
            items.map((item) => ({
              id: item.id,
              day_no: Number(item.day_no),
              start_time: item.start_time ?? '',
              end_time: item.end_time,
              title: item.title ?? '',
              room: item.room,
            })),
          ),
          readDays.current ?? current,
        )
      }
    />
  );
}

function Speakers({ eventId }: { eventId: string }) {
  const speakers = useSpeakers(eventId);
  const set = useSetSpeakers(eventId);
  const start = useStart(ready(speakers), () => speakers.data ?? []);
  if (!start) return <Waiting queries={[speakers]} />;
  return (
    <ListForm
      title={t.speakers}
      hint={t.speakersHint}
      fields={SPEAKER_FIELDS}
      limit={20}
      itemName={t.speaker}
      addLabel={t.addSpeaker}
      saveLabel={t.saveSpeakers}
      initial={start.value}
      latest={async () => (await speakers.refetch({ throwOnError: true })).data ?? []}
      save={async (items) =>
        inOrder(await set.mutateAsync(items.map((item) => ({ ...item, name: item.name ?? '' }))))
      }
    />
  );
}

function Faqs({ eventId }: { eventId: string }) {
  const faqs = useFaqs(eventId);
  const set = useSetFaqs(eventId);
  const start = useStart(ready(faqs), () => faqs.data ?? []);
  if (!start) return <Waiting queries={[faqs]} />;
  return (
    <ListForm
      title={t.faqs}
      hint={t.faqsHint}
      fields={FAQ_FIELDS}
      limit={30}
      itemName={t.faq}
      addLabel={t.addFaq}
      saveLabel={t.saveFaqs}
      initial={start.value}
      latest={async () => (await faqs.refetch({ throwOnError: true })).data ?? []}
      save={async (items) =>
        inOrder(
          await set.mutateAsync(
            items.map((item) => ({ id: item.id, question: item.question ?? '', answer: item.answer ?? '' })),
          ),
        )
      }
    />
  );
}

type Details = { name: string; email: string; phone: string };

function ContactForm({
  eventId,
  closed,
  initial,
  latest,
}: {
  eventId: string;
  closed: boolean;
  initial: Details | null;
  latest: () => Promise<Details | null>;
}) {
  const set = useSetContact(eventId);
  const saving = useSaving();
  const [name, setName] = useState(initial?.name ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  // A number already saved was agreed to when it was saved. A new one needs the tick again.
  const [agreed, setAgreed] = useState(!!initial?.phone);
  const [saved, setSaved] = useState(initial);
  const [newer, setNewer] = useState<{ value: Details | null } | null>(null);
  const [done, setDone] = useState(false);
  const [asking, setAsking] = useState(false);

  const badEmail = !!email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const badPhone = !!phone.trim() && !isValidPhone(phone);
  const valid =
    name.trim().length >= 2 &&
    (!!email.trim() || !!phone.trim()) &&
    !badEmail &&
    !badPhone &&
    (!phone.trim() || agreed);

  const typed = (setter: (text: string) => void) => (text: string) => {
    setter(text);
    setDone(false);
    saving.setProblem(null);
  };

  function show(details: Details | null) {
    setName(details?.name ?? '');
    setEmail(details?.email ?? '');
    setPhone(details?.phone ?? '');
    setAgreed(!!details?.phone);
    setSaved(details);
  }

  const remove = () =>
    void saving.run(async () => {
      await set.mutateAsync(null);
      show(null);
      setNewer(null);
      setAsking(false);
      setDone(true);
    });

  return (
    <View style={styles.section}>
      <SectionTitle>{t.contact}</SectionTitle>
      {closed && saved ? <ThemedText>{saved.name}</ThemedText> : null}
      {closed ? null : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t.contactHint}
          </ThemedText>
          <TextField
            label={t.contactName}
            value={name}
            // Another name may be another person: their number needs their own yes.
            onChangeText={typed((text) => {
              setName(text);
              setAgreed(false);
            })}
            maxLength={120}
            editable={!saving.busy}
          />
          <TextField
            label={t.email}
            value={email}
            onChangeText={typed(setEmail)}
            maxLength={254}
            editable={!saving.busy}
            keyboardType="email-address"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect={false}
            hint={badEmail ? t.badEmail : undefined}
          />
          <TextField
            label={t.phone}
            value={phone}
            onChangeText={typed((text) => {
              setPhone(text);
              setAgreed(false);
            })}
            editable={!saving.busy}
            keyboardType="phone-pad"
            inputMode="tel"
            hint={badPhone ? t.badPhone : undefined}
          />
          {phone.trim() ? <Checkbox label={t.agreed} checked={agreed} disabled={saving.busy} onChange={setAgreed} /> : null}
        </>
      )}
      {saving.problem ? <Notice tone="danger">{saving.problem}</Notice> : null}
      {done ? <Notice tone="success">{t.saved}</Notice> : null}
      {newer ? (
        <>
          <Notice tone="danger">{t.changedElsewhere}</Notice>
          <Button
            label={t.loadLatest}
            variant="secondary"
            onPress={() => {
              show(newer.value);
              setNewer(null);
            }}
          />
        </>
      ) : null}
      {closed ? null : (
        <Button
          label={t.saveContact}
          loading={saving.busy && !asking}
          disabled={!valid}
          onPress={() =>
            void saving.run(async () => {
              const now = await latest();
              if (JSON.stringify(now) !== JSON.stringify(saved)) {
                setNewer({ value: now });
                return;
              }
              setNewer(null);
              // As the database will keep it, so that the next save compares like with like.
              const next = {
                name: name.trim(),
                email: email.trim().toLowerCase(),
                phone: phone.trim() ? normalizePhone(phone) : '',
              };
              await set.mutateAsync({ name: next.name, email: next.email || null, phone: next.phone || null });
              show(next);
              setDone(true);
            })
          }
        />
      )}
      {saved && !asking ? (
        <Button label={t.removeContact} variant="plain" onPress={() => setAsking(true)} />
      ) : null}
      {asking ? (
        <Ask text={t.removeContactAsk} yes={t.remove} busy={saving.busy} onYes={remove} onNo={() => setAsking(false)} />
      ) : null}
    </View>
  );
}

function Contact({ eventId, closed }: { eventId: string; closed: boolean }) {
  const contact = useContact(eventId);
  const phone = useContactPhone(eventId, !!contact.data);
  const details = (row: { name: string; email: string | null }, number: string | null | undefined): Details => ({
    name: row.name,
    email: row.email ?? '',
    phone: number ?? '',
  });
  // Once only also keeps the form when a first save turns the number query on.
  const start = useStart(ready(contact) && (!contact.data || ready(phone)), () =>
    contact.data ? details(contact.data, phone.data) : null,
  );
  if (!start) return <Waiting queries={[contact, phone]} />;
  // A finished event with no contact has nothing left to remove.
  if (closed && !start.value) return null;

  const latest = async () => {
    const row = (await contact.refetch({ throwOnError: true })).data;
    return row ? details(row, (await phone.refetch({ throwOnError: true })).data) : null;
  };
  return <ContactForm eventId={eventId} closed={closed} initial={start.value} latest={latest} />;
}

/** `closed`: completed or cancelled, when only removing the contact is still allowed. */
export function EventPageEditor({ eventId, closed }: { eventId: string; closed: boolean }) {
  return (
    <View style={styles.page}>
      {closed ? <Notice>{t.closed}</Notice> : null}
      {closed ? null : <Agenda eventId={eventId} />}
      {closed ? null : <Speakers eventId={eventId} />}
      {closed ? null : <Faqs eventId={eventId} />}
      <Contact eventId={eventId} closed={closed} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: Spacing.five, width: '100%', maxWidth: 620 },
  section: { gap: Spacing.two },
  card: { padding: Spacing.three, borderRadius: Radius.control, gap: Spacing.two },
  multiline: { minHeight: 92, paddingTop: Spacing.two, textAlignVertical: 'top' },
});
