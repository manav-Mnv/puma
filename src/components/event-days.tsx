import { StyleSheet, View } from 'react-native';

import { ThemedText } from './themed-text';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatEventDate, formatEventTimeRange } from '@/lib/datetime';
import { strings } from '@/lib/strings';

const t = strings.events.days;

type Day = {
  id: number;
  day_no: number;
  label: string | null;
  starts_at: string;
  ends_at: string;
  came?: boolean;
};

/** One line per day. With `marks` (on a ticket) each day says whether the person was checked in. */
export function EventDays({ days, marks }: { days: Day[]; marks?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.list}>
      {days.map((day) => {
        const name = t.day(day.day_no, day.label);
        const when = `${formatEventDate(day.starts_at)}, ${strings.events.istTime(formatEventTimeRange(day.starts_at, day.ends_at))}`;
        const mark = marks ? (day.came ? t.came : t.notCame) : null;
        return (
          <View
            key={day.id}
            accessible
            accessibilityLabel={[name, when, mark].filter(Boolean).join(', ')}
            style={[styles.day, { borderColor: day.came ? theme.success : theme.border }, day.came ? { backgroundColor: theme.successSoft } : null]}>
            <ThemedText type="smallBold">{name}</ThemedText>
            <ThemedText type="small">{when}</ThemedText>
            {mark ? (
              <ThemedText type="smallBold" style={day.came ? { color: theme.success } : null}>
                {mark}
              </ThemedText>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  day: { borderWidth: 1.5, borderRadius: Radius.surface / 2, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
});
