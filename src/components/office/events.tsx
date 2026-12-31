// The staff home page: a plain list of events.
import { Link, router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Band, Empty, Meter, Page, ui } from './ui';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { Icon } from '@/components/icon';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Paint } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useStaffMenu } from '@/hooks/use-staff-menu';
import { useEvents, type FeedEvent } from '@/lib/api/events';
import { useStaffEvents } from '@/lib/api/portal';
import { addDays, formatClock, formatEventDate, istToday, toIstParts } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

type List = 'open' | 'waiting' | 'todo' | 'finished' | 'campus';

/** "Thu, 31 Dec to Sat, 2 Jan" or "Fri, 1 Jan, 1:30 pm", in IST. */
export function whenOf(e: FeedEvent) {
  const from = toIstParts(e.starts_at!);
  const until = toIstParts(e.ends_at!);
  const t = strings.office.events;
  // An event that only runs past midnight is still one evening.
  const days = from.date !== until.date && Date.parse(e.ends_at!) - Date.parse(e.starts_at!) > 24 * 3600_000;
  return days
    ? t.toDate(formatEventDate(e.starts_at!), formatEventDate(e.ends_at!))
    : t.at(formatEventDate(e.starts_at!), formatClock(from.time));
}

export function OfficeEvents() {
  const t = strings.office.events;
  const mine = useStaffEvents();
  const campus = useEvents('');
  const { items, waiting } = useStaffMenu();
  const [list, setList] = useState<List>('open');
  const [search, setSearch] = useState('');
  const today = istToday();
  const [openedAt] = useState(() => Date.now());

  const all = mine.data ?? [];
  const withStatus = (...wanted: string[]) => all.filter((e) => wanted.includes(e.status ?? ''));
  const lists: Record<List, FeedEvent[]> = {
    open: withStatus('published'),
    waiting: withStatus('pending'),
    todo: withStatus('rejected', 'draft').filter((e) => mine.runs(e)),
    finished: withStatus('completed', 'cancelled'),
    campus: campus.data ?? [],
  };
  const counted = (name: string, key: List) => (lists[key].length ? `${name} (${lists[key].length})` : name);
  const makes = items.some((item) => item.key === 'create');
  const options: { value: List; label: string }[] = [
    { value: 'open', label: t.open },
    ...(makes || all.some((e) => mine.runs(e))
      ? [
          { value: 'waiting' as const, label: counted(t.waiting, 'waiting') },
          { value: 'todo' as const, label: counted(t.todo, 'todo') },
        ]
      : []),
    { value: 'finished', label: t.finished },
    // The super admin already looks after everything.
    ...(mine.isSuperAdmin ? [] : [{ value: 'campus' as const, label: t.campus }]),
  ];

  const loading = list === 'campus' ? campus.isPending : mine.isPending;
  const error = list === 'campus' ? campus.error : mine.error;
  const term = search.trim().toLowerCase();
  const newestFirst = list === 'finished';
  const shown = lists[list]
    .filter((e) => !term || `${e.title} ${e.organizer_name} ${e.venue}`.toLowerCase().includes(term))
    .sort((a, b) => (Date.parse(a.starts_at!) - Date.parse(b.starts_at!)) * (newestFirst ? -1 : 1));

  const nextWeek = addDays(today, 7);
  const starts = (e: FeedEvent) => toIstParts(e.starts_at!).date;
  const ends = (e: FeedEvent) => toIstParts(e.ends_at!).date;
  const over = (e: FeedEvent) => Date.parse(e.ends_at!) < openedAt;
  const groups =
    list === 'open' || list === 'campus'
      ? [
          { title: t.ended, items: shown.filter(over) },
          { title: t.today, items: shown.filter((e) => !over(e) && starts(e) <= today && ends(e) >= today) },
          { title: t.week, items: shown.filter((e) => !over(e) && starts(e) > today && starts(e) <= nextWeek) },
          { title: t.later, items: shown.filter((e) => !over(e) && starts(e) > nextWeek) },
        ]
      : [{ title: '', items: shown }];

  const approvals = items.find((item) => item.key === 'approvals');
  const returned = lists.todo.filter((e) => e.status === 'rejected').length;

  return (
    <Page
      title={t.title}
      action={makes ? <Button label={strings.office.items.create} icon="plus" onPress={() => router.navigate('/create')} /> : null}>
      {waiting && approvals ? (
        <Band text={t.requests(waiting)}>
          <Button label={t.openRequests} onPress={() => router.navigate(approvals.href as Href)} />
        </Band>
      ) : null}
      {!waiting && returned && list !== 'todo' ? (
        <Band text={t.returned(returned)}>
          <Button label={t.openReturned} onPress={() => setList('todo')} />
        </Band>
      ) : null}

      <View style={styles.tools}>
        <ChipGroup label={t.show} hideLabel options={options} value={list} onChange={setList} />
        <View style={styles.search}>
          <TextField label={t.search} hideLabel icon="search" placeholder={t.search} value={search} onChangeText={setSearch} />
        </View>
      </View>

      {mine.scopeError ? (
        <>
          <Notice tone="danger">{t.scopeFailed}</Notice>
          <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={mine.refetch} />
        </>
      ) : null}

      {loading ? (
        <SkeletonList />
      ) : error ? (
        <>
          <Notice tone="danger">{errorMessage(error)}</Notice>
          <Button
            label={strings.common.retry}
            variant="secondary"
            style={styles.left}
            onPress={() => (list === 'campus' ? void campus.refetch() : mine.refetch())}
          />
        </>
      ) : shown.length ? (
        groups
          .filter((g) => g.items.length)
          .map((g) => (
            <View key={g.title} role="list">
              {g.title ? <ThemedText type="heading">{g.title}</ThemedText> : null}
              {g.items.map((e) => (
                <EventRow key={e.id} event={e} mine={list !== 'campus' && mine.runs(e)} />
              ))}
            </View>
          ))
      ) : (
        <Empty title={term ? t.noMatch : t.none} body={term ? t.noMatchBody : makes ? t.noneBody : t.noneBodyHelper} />
      )}
    </Page>
  );
}

function EventRow({ event: e, mine }: { event: FeedEvent; mine: boolean }) {
  const theme = useTheme();
  const t = strings.office;
  const href = mine && (e.status === 'draft' || e.status === 'rejected') ? `/create?id=${e.id}` : `/event/${e.id}`;
  const quiet = e.status !== 'published' && e.status !== 'completed';
  const going = e.registered_count ?? 0;
  const [hovered, setHovered] = useState(false);
  return (
    <Link href={href as Href} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${e.title}, ${whenOf(e)}`}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        // `asChild` drops function styles on web, so this one is a plain object.
        style={StyleSheet.flatten([
          styles.row,
          { borderColor: theme.border },
          hovered && { backgroundColor: theme.backgroundElement },
        ])}>
        <Badge badge={badgeFor(e.title ?? '')} size={58} onWhite />
        <View style={ui.flex}>
          <ThemedText style={ui.bold}>{e.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {e.organizer_name}
          </ThemedText>
          {e.status === 'rejected' && e.remarks ? (
            <ThemedText type="small" themeColor="danger">
              {t.create.sentBackNote(e.remarks)}
            </ThemedText>
          ) : null}
        </View>
        <View style={styles.when}>
          <ThemedText style={ui.medium}>{whenOf(e)}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {e.venue}
          </ThemedText>
        </View>
        <View style={styles.seats}>
          {quiet ? (
            <Status status={e.status} />
          ) : (
            <>
              <ThemedText type="small" style={ui.medium}>
                {t.seats(going, e.seat_limit)}
              </ThemedText>
              {e.seat_limit ? <Meter part={going} whole={e.seat_limit} /> : null}
            </>
          )}
        </View>
        <Icon name="next" size={20} color={theme.textSecondary} />
      </Pressable>
    </Link>
  );
}

/** The state in words, with a colour that repeats it. */
export function Status({ status }: { status: FeedEvent['status'] }) {
  const theme = useTheme();
  const t = strings.office.status;
  const plain = { backgroundColor: theme.backgroundElement, color: theme.text };
  const look = {
    draft: { ...plain, label: t.draft },
    pending: { backgroundColor: Paint.yellow, color: Paint.ink, label: t.waiting },
    rejected: { backgroundColor: theme.dangerSoft, color: theme.danger, label: t.returned },
    published: { backgroundColor: theme.successSoft, color: theme.success, label: t.live },
    completed: { ...plain, label: t.finished },
    cancelled: { ...plain, label: t.cancelled },
  }[status ?? 'draft'];
  return (
    <View style={[styles.status, { backgroundColor: look.backgroundColor }]}>
      <ThemedText type="small" style={[ui.medium, { color: look.color }]}>
        {look.label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  tools: { gap: 16 },
  search: { maxWidth: 460, width: '100%' },
  left: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 20, minHeight: 92, paddingVertical: 14, paddingHorizontal: 12, marginHorizontal: -12, borderBottomWidth: 1 },
  when: { width: 250 },
  seats: { width: 178, gap: 8 },
  status: { alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 },
});
