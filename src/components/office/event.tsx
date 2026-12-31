// The staff page of one event. What shows depends on what the database lets this person do.
import { router, type Href } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Certificates } from './event-certificates';
import { Door } from './event-door';
import { People } from './event-people';
import { Team } from './event-team';
import { Status, whenOf } from './events';
import { Fact, Line, Page, Panel, ui } from './ui';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { useStaffMenu } from '@/hooks/use-staff-menu';
import { useEventDays, type EventDay } from '@/lib/api/days';
import { useEvent, type FeedEvent } from '@/lib/api/events';
import { useEventQuestions } from '@/lib/api/questions';
import { useCanReviewEvent, useCanSeeRegistrations, useIsScopeAdmin } from '@/lib/api/roles';
import { useSession } from '@/lib/api/session';
import { useCanCheckIn, useIsEventOrganizer } from '@/lib/api/tickets';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.event;
type Section = keyof typeof t.sections;

const back = () => ({ label: t.back, onPress: () => router.navigate('/') });

function Waiting({ children }: { children?: ReactElement | ReactElement[] }) {
  return (
    <Page title={strings.office.events.title} back={back()}>
      {children ?? <SkeletonList rows={5} />}
    </Page>
  );
}

/** `fallback` is the student page, for someone with no staff part in this event. */
export function OfficeEventPage({ id, fallback }: { id: string; fallback: ReactElement }) {
  const { session } = useSession();
  const event = useEvent(id);
  const organizer = useIsEventOrganizer(id);
  const sees = useCanSeeRegistrations(id);
  const reviews = useCanReviewEvent(id);
  const reads = [event, organizer, sees, reviews];

  // Signed out, or no such event: the student page says so.
  if (!session || event.data === null) return fallback;
  const failed = reads.find((r) => r.error && r.data === undefined);
  const offline = reads.some((r) => r.isPending && r.fetchStatus === 'paused');
  if (failed || offline) {
    return (
      <Waiting>
        <Notice tone="danger">{offline ? t.offline : errorMessage(failed!.error)}</Notice>
        <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => reads.forEach((r) => void r.refetch())} />
      </Waiting>
    );
  }
  // Nothing of the student page shows until we know which page this person gets.
  if (reads.some((r) => r.isPending) || !event.data) return <Waiting />;
  if (!organizer.data && !sees.data && !reviews.data) return fallback;
  return (
    <EventPage
      event={event.data}
      runs={organizer.data === true}
      sees={organizer.data === true || sees.data === true}
      reviews={reviews.data === true}
    />
  );
}

type Rights = { runs: boolean; sees: boolean; reviews: boolean };

function EventPage({ event: e, runs, sees, reviews }: { event: FeedEvent } & Rights) {
  const id = e.id!;
  const days = useEventDays(id);
  const questions = useEventQuestions(id);
  // Scope admins get the full list too; a coordinator does not (the database checks again).
  const scope = useIsScopeAdmin(e.institute_id, e.department_id);
  const approvals = useStaffMenu().items.find((item) => item.key === 'approvals');
  const [chosen, setChosen] = useState<Section>('people');
  const areaAdmin = scope.data === true;
  const door = useCanCheckIn(id).data === true && e.status !== 'cancelled';
  const shown = {
    people: sees,
    checkin: door,
    team: runs || areaAdmin,
    certificates: runs || areaAdmin,
    questions: true,
  };
  const sections = (Object.keys(shown) as Section[]).filter((s) => shown[s]);
  const section = sections.includes(chosen) ? chosen : sections[0];

  const change = runs && e.status !== 'completed' && e.status !== 'cancelled';
  const label = e.status === 'draft' ? t.finishDraft : e.status === 'rejected' ? t.changeAgain : t.change;
  const edit = () => router.navigate(`/event/${id}/edit` as Href);
  const going = e.registered_count ?? 0;

  return (
    <Page
      title={e.title ?? ''}
      back={back()}
      lead={<Badge badge={badgeFor(e.title ?? '')} size={92} onWhite />}
      action={
        reviews && e.status === 'pending' && approvals ? (
          <Button label={t.review} onPress={() => router.navigate(approvals.href as Href)} />
        ) : change ? (
          <Button label={label} variant={e.status === 'published' ? 'secondary' : 'primary'} onPress={edit} />
        ) : null
      }>
      <View style={ui.wrap}>
        <Status status={e.status} />
        {e.status === 'pending' ? <ThemedText themeColor="textSecondary">{t.pending}</ThemedText> : null}
        {e.status === 'draft' ? <ThemedText themeColor="textSecondary">{t.draft}</ThemedText> : null}
      </View>
      {e.status === 'rejected' && e.remarks ? (
        <Panel>
          <View style={ui.wrap}>
            <Fact label={t.note}>{e.remarks}</Fact>
          </View>
        </Panel>
      ) : null}
      {e.description ? <ThemedText style={styles.about}>{e.description}</ThemedText> : null}
      <View style={styles.facts}>
        <Fact label={t.when}>{whenAll(e, days.data)}</Fact>
        <Fact label={t.where}>{e.venue || t.noPlace}</Fact>
        <Fact label={t.host}>{e.organizer_name}</Fact>
        <Fact label={t.seats}>{strings.office.seats(going, e.seat_limit)}</Fact>
      </View>
      <Button
        label={change ? t.runEvent : t.student}
        variant="secondary"
        style={styles.left}
        onPress={() => router.push(`/event/${id}?view=student` as Href)}
      />
      {sections.length > 1 ? (
        <ChipGroup
          label={t.section}
          hideLabel
          options={sections.map((s) => ({ value: s, label: t.sections[s] }))}
          value={section}
          onChange={setChosen}
        />
      ) : null}
      {section === 'people' ? (
        // Which list to ask for is not known until the scope answer is in.
        !runs && scope.error && scope.data === undefined ? (
          <>
            <Notice tone="danger">{errorMessage(scope.error)}</Notice>
            <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => void scope.refetch()} />
          </>
        ) : !runs && scope.isPending ? (
          <SkeletonList />
        ) : (
          <People event={e} full={runs || areaAdmin} questions={questions} />
        )
      ) : section === 'checkin' ? (
        <Door event={e} runs={runs} />
      ) : section === 'certificates' ? (
        <Certificates event={e} runs={runs} />
      ) : section === 'team' ? (
        <Team event={e} runs={runs} areaAdmin={areaAdmin} />
      ) : (
        <Questions questions={questions} onChange={change ? edit : undefined} />
      )}
    </Page>
  );
}

/** Every day with its times; the short form until the days arrive. */
function whenAll(e: FeedEvent, days: EventDay[] | undefined) {
  if (!days?.length) return whenOf(e);
  const when = (d: { starts_at: string; ends_at: string }) =>
    `${formatEventDate(d.starts_at)}, ${formatEventTimeRange(d.starts_at, d.ends_at)}`;
  if (days.length === 1) return when(days[0]);
  return days.map((d) => t.dayLine(d.day_no, d.label, when(d))).join('\n');
}

function Questions({ questions, onChange }: { questions: ReturnType<typeof useEventQuestions>; onChange?: () => void }) {
  if (questions.data === undefined) {
    if (questions.fetchStatus === 'paused') return <Notice tone="danger">{t.offline}</Notice>;
    if (!questions.error) return <SkeletonList />;
    return (
      <>
        <Notice tone="danger">{errorMessage(questions.error)}</Notice>
        <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => void questions.refetch()} />
      </>
    );
  }
  const asked = questions.data.filter((q) => !q.archived_at);
  return (
    <View style={styles.block}>
      <View style={ui.row}>
        <View style={ui.flex}>
          <ThemedText type="subtitle">{asked.length ? t.sections.questions : t.noQuestions}</ThemedText>
          <ThemedText themeColor="textSecondary">{asked.length ? t.questionsBody : t.noQuestionsBody}</ThemedText>
        </View>
        {onChange ? <Button label={t.changeQuestions} variant="secondary" onPress={onChange} /> : null}
      </View>
      <View role="list">
        {asked.map((q) => (
          <View key={q.id} role="listitem">
            <Line>
              <ThemedText style={[ui.flex, ui.medium]}>{q.label}</ThemedText>
              <ThemedText themeColor="textSecondary">
                {q.required ? strings.office.create.required : strings.office.create.optional}
              </ThemedText>
            </Line>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  about: { maxWidth: 720 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  left: { alignSelf: 'flex-start' },
  block: { gap: 16 },
});
