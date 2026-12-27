import { router, useLocalSearchParams } from 'expo-router';

import { EventForm } from '@/components/event-form';
import { Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { useEvent, useUpdateEvent } from '@/lib/api/events';
import { errorMessage, strings } from '@/lib/strings';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const event = useEvent(id);
  const update = useUpdateEvent(id);
  const data = event.data;

  return (
    <Screen title={strings.organizer.edit} backTo="/manage">
      {event.isPending ? <SkeletonList /> : null}
      {event.error ? <Notice tone="danger">{errorMessage(event.error)}</Notice> : null}
      {!event.isPending && !event.error && !data ? <Notice>{strings.events.notFound}</Notice> : null}
      {data?.starts_at && data.ends_at ? (
        <>
          <Notice>{strings.organizer.editNote}</Notice>
          {data.club_id && data.status === 'published' ? (
            <Notice tone="warning">{strings.organizer.editClubNote}</Notice>
          ) : null}
          <EventForm
            initial={{
              title: data.title ?? '',
              description: data.description ?? '',
              venue: data.venue ?? '',
              startsAt: data.starts_at,
              endsAt: data.ends_at,
              seatLimit: data.seat_limit,
            }}
            submitLabel={strings.organizer.save}
            pending={update.isPending}
            error={update.error}
            onSubmit={(input) => update.mutate(input, { onSuccess: () => router.back() })}
          />
        </>
      ) : null}
    </Screen>
  );
}
