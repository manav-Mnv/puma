import { useLocalSearchParams } from 'expo-router';

import { EventWizard } from '@/components/event-wizard';
import { Screen } from '@/components/screen';
import { MaxContentWidth, ReadingWidth } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';
import { strings } from '@/lib/strings';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const wide = useWide();

  return (
    <Screen title={strings.organizer.edit} backTo="/manage" width={wide ? MaxContentWidth : ReadingWidth}>
      <EventWizard eventId={id} />
    </Screen>
  );
}
