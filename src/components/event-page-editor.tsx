// Where the people who run an event write its speakers, questions and contact.
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from './button';
import { Checkbox } from './checkbox';
import { Ask, useSaving } from './office/ui';
import { Notice, SectionTitle } from './screen';
import { SkeletonList } from './skeleton';
import { TextField } from './text-field';
import { ThemedText } from './themed-text';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  useContact,
  useContactPhone,
  useFaqs,
  useSetContact,
  useSetFaqs,
  useSetSpeakers,
  useSpeakers,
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

const ready = (query: Loading) => query.data !== undefined && query.isFetchedAfterMount;

type Field = { name: string; label: string; max: number; min?: number; multiline?: boolean };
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
  save,
}: {
  title: string;
  hint: string;
  fields: Field[];
  limit: number;
  itemName: (n: number) => string;
  addLabel: string;
  saveLabel: string;
  initial: Saved[];
  save: (items: ({ id?: string } & Record<string, string | undefined | null>)[]) => Promise<Saved[]>;
}) {
  const theme = useTheme();
  const [rows, setRows] = useState(() => toRows(initial, fields));
  const [saved, setSaved] = useState(() => written(rows));
  const [done, setDone] = useState(false);
  const added = useRef(0);
  const saving = useSaving();
  const changed = written(rows) !== saved;
  const complete = rows.every((row) =>
    fields.every((field) => row.values[field.name].trim().length >= (field.min ?? 0)),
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
          {fields.map((field) => (
            <TextField
              key={field.name}
              label={field.label}
              value={row.values[field.name]}
              maxLength={field.max}
              multiline={field.multiline}
              style={field.multiline ? styles.multiline : undefined}
              onChangeText={(text) =>
                change(rows.map((r) => (r.key === row.key ? { ...r, values: { ...r.values, [field.name]: text } } : r)))
              }
            />
          ))}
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
          const values = Object.fromEntries(fields.map((field) => [field.name, '']));
          change([...rows, { key: `new-${added.current}`, values }]);
        }}
      />
      {saving.problem ? <Notice tone="danger">{saving.problem}</Notice> : null}
      {done ? <Notice tone="success">{t.saved}</Notice> : null}
      <Button
        label={saveLabel}
        loading={saving.busy}
        disabled={!changed || !complete}
        onPress={() =>
          void saving.run(async () => {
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

function Speakers({ eventId }: { eventId: string }) {
  const speakers = useSpeakers(eventId);
  const set = useSetSpeakers(eventId);
  if (!ready(speakers)) return <Waiting queries={[speakers]} />;
  return (
    <ListForm
      title={t.speakers}
      hint={t.speakersHint}
      fields={SPEAKER_FIELDS}
      limit={20}
      itemName={t.speaker}
      addLabel={t.addSpeaker}
      saveLabel={t.saveSpeakers}
      initial={speakers.data ?? []}
      save={async (items) =>
        inOrder(await set.mutateAsync(items.map((item) => ({ ...item, name: item.name ?? '' }))))
      }
    />
  );
}

function Faqs({ eventId }: { eventId: string }) {
  const faqs = useFaqs(eventId);
  const set = useSetFaqs(eventId);
  if (!ready(faqs)) return <Waiting queries={[faqs]} />;
  return (
    <ListForm
      title={t.faqs}
      hint={t.faqsHint}
      fields={FAQ_FIELDS}
      limit={30}
      itemName={t.faq}
      addLabel={t.addFaq}
      saveLabel={t.saveFaqs}
      initial={faqs.data ?? []}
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

function ContactForm({
  eventId,
  closed,
  initial,
}: {
  eventId: string;
  closed: boolean;
  initial: { name: string; email: string; phone: string } | null;
}) {
  const set = useSetContact(eventId);
  const saving = useSaving();
  const [name, setName] = useState(initial?.name ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  // A number already saved was agreed to when it was saved. A new one needs the tick again.
  const [agreed, setAgreed] = useState(!!initial?.phone);
  const [exists, setExists] = useState(!!initial);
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

  const remove = () =>
    void saving.run(async () => {
      await set.mutateAsync(null);
      setName('');
      setEmail('');
      setPhone('');
      setAgreed(false);
      setExists(false);
      setAsking(false);
      setDone(true);
    });

  return (
    <View style={styles.section}>
      <SectionTitle>{t.contact}</SectionTitle>
      {closed && exists ? <ThemedText>{name}</ThemedText> : null}
      {closed ? null : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t.contactHint}
          </ThemedText>
          <TextField label={t.contactName} value={name} onChangeText={typed(setName)} maxLength={120} />
          <TextField
            label={t.email}
            value={email}
            onChangeText={typed(setEmail)}
            maxLength={254}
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
            keyboardType="phone-pad"
            inputMode="tel"
            hint={badPhone ? t.badPhone : undefined}
          />
          {phone.trim() ? <Checkbox label={t.agreed} checked={agreed} onChange={setAgreed} /> : null}
        </>
      )}
      {saving.problem ? <Notice tone="danger">{saving.problem}</Notice> : null}
      {done ? <Notice tone="success">{t.saved}</Notice> : null}
      {closed ? null : (
        <Button
          label={t.saveContact}
          loading={saving.busy && !asking}
          disabled={!valid}
          onPress={() =>
            void saving.run(async () => {
              await set.mutateAsync({
                name: name.trim(),
                email: email.trim() || null,
                phone: phone.trim() ? normalizePhone(phone) : null,
              });
              setExists(true);
              setDone(true);
            })
          }
        />
      )}
      {exists && !asking ? (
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
  // What the form starts from is taken once: a first save turns the number query on, and that
  // must not swap the form for a skeleton and lose what is on it.
  const [initial, setInitial] = useState<{ name: string; email: string; phone: string } | null>();
  if (initial === undefined) {
    if (!ready(contact) || (contact.data && !ready(phone))) return <Waiting queries={[contact, phone]} />;
    setInitial(
      contact.data ? { name: contact.data.name, email: contact.data.email ?? '', phone: phone.data ?? '' } : null,
    );
    return null;
  }
  // A finished event with no contact has nothing left to remove.
  if (closed && !initial) return null;
  return <ContactForm eventId={eventId} closed={closed} initial={initial} />;
}

/** `closed`: completed or cancelled, when only removing the contact is still allowed. */
export function EventPageEditor({ eventId, closed }: { eventId: string; closed: boolean }) {
  return (
    <View style={styles.page}>
      {closed ? <Notice>{t.closed}</Notice> : null}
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
