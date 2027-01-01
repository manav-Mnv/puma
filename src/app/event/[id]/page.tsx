import { useLocalSearchParams, type Href } from 'expo-router';

import { Button } from '@/components/button';
import { EventPageEditor } from '@/components/event-page-editor';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { useEvent } from '@/lib/api/events';
import { useIsEventOrganizer } from '@/lib/api/tickets';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.pageEditor;

/** Speakers, questions and contact, for the people who run the event. The database checks again. */
export default function EventPageDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const event = useEvent(id);
  const runs = useIsEventOrganizer(id);
  const error = event.error ?? runs.error;
  const status = event.data?.status;

  return (
    <Screen title={t.title} backTo={`/event/${id}?view=student` as Href}>
      {runs.data === true && event.data ? (
        <EventPageEditor eventId={id} closed={status === 'completed' || status === 'cancelled'} />
      ) : error ? (
        <>
          <Notice tone="danger">{errorMessage(error)}</Notice>
          <Button
            label={strings.common.retry}
            variant="secondary"
            onPress={() => {
              void event.refetch();
              void runs.refetch();
            }}
          />
        </>
      ) : runs.data === false || event.data === null ? (
        <Notice>{t.notAllowed}</Notice>
      ) : (
        <SkeletonList />
      )}
    </Screen>
  );
}
