// A team member's own yes or no: nobody else can show their name or number for them.
import { StyleSheet, View } from 'react-native';

import { Button } from './button';
import { Checkbox } from './checkbox';
import { useSaving } from './office/ui';
import { Notice } from './screen';
import { ThemedText } from './themed-text';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useMyTeamPlace, useSetMyVisibility } from '@/lib/api/event-page';
import { strings } from '@/lib/strings';

const t = strings.teamConsent;

/** Renders nothing for someone who is not on the event's team. */
export function TeamConsent({ eventId }: { eventId: string }) {
  const theme = useTheme();
  const place = useMyTeamPlace(eventId);
  const set = useSetMyVisibility(eventId);
  const saving = useSaving();
  const mine = place.data;

  if (!mine) {
    return place.isError ? (
      <View style={styles.box}>
        <Notice tone="danger">{t.failed}</Notice>
        <Button label={strings.common.retry} variant="secondary" onPress={() => void place.refetch()} />
      </View>
    ) : null;
  }

  const choose = (showMe: boolean, showPhone: boolean) => {
    if (saving.busy) return;
    void saving.run(() => set.mutateAsync({ showMe, showPhone }));
  };

  return (
    <View style={[styles.box, styles.card, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold">{t.title}</ThemedText>
      <Checkbox label={t.name} checked={mine.show_me} onChange={(next) => choose(next, next && mine.show_phone)} />
      {mine.show_me ? (
        <Checkbox label={t.phone} checked={mine.show_phone} onChange={(next) => choose(true, next)} />
      ) : null}
      {saving.problem ? <Notice tone="danger">{saving.problem}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: Spacing.two, width: '100%', maxWidth: 620 },
  card: { padding: Spacing.three, borderRadius: Radius.control },
});
