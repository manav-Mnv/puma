import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ChipGroup } from './chip-group';
import { Icon, type IconName } from './icon';
import { ThemedText } from './themed-text';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatClock, formatFullDate, istToday } from '@/lib/datetime';
import { strings } from '@/lib/strings';

const t = strings.picker;

function FieldButton({
  label,
  text,
  icon,
  open,
  onPress,
}: {
  label: string;
  text: string;
  icon: IconName;
  open: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${text}`}
        accessibilityState={{ expanded: open }}
        onPress={onPress}
        style={[
          styles.button,
          { backgroundColor: theme.backgroundElement, borderColor: open ? theme.text : theme.backgroundElement },
        ]}>
        <Icon name={icon} size={20} themeColor="textSecondary" />
        <ThemedText>{text}</ThemedText>
      </Pressable>
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Month calendar. Same picker on iPhone, Android and web; past days are off. */
export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (date: string) => void }) {
  const theme = useTheme();
  const [today] = useState(istToday);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState((value || today).slice(0, 7));

  const [year, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const mondayFirst = (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7;
  const cells = [...Array<null>(mondayFirst).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const move = (by: number) => setMonth(new Date(Date.UTC(year, m - 1 + by, 1)).toISOString().slice(0, 7));
  const monthName = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(
    new Date(Date.UTC(year, m - 1, 1))
  );

  return (
    <View style={styles.field}>
      <FieldButton
        label={label}
        text={value ? formatFullDate(value) : t.chooseDay}
        icon="calendar"
        open={open}
        onPress={() => setOpen(!open)}
      />
      {open ? (
        <View style={[styles.panel, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.monthRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.previousMonth}
              disabled={month <= today.slice(0, 7)}
              onPress={() => move(-1)}
              style={[styles.arrow, month <= today.slice(0, 7) && styles.off]}>
              <Icon name="back" />
            </Pressable>
            <ThemedText type="smallBold" accessibilityLiveRegion="polite">
              {monthName}
            </ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel={t.nextMonth} onPress={() => move(1)} style={styles.arrow}>
              <Icon name="next" />
            </Pressable>
          </View>
          <View style={styles.grid}>
            {t.weekdays.map((d) => (
              <View key={d} style={styles.cell}>
                <ThemedText type="small" themeColor="textSecondary">
                  {d}
                </ThemedText>
              </View>
            ))}
            {cells.map((day, i) => {
              if (!day) return <View key={`gap-${i}`} style={styles.cell} />;
              const date = `${month}-${pad(day)}`;
              const selected = date === value;
              const past = date < today;
              return (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityLabel={formatFullDate(date)}
                  accessibilityState={{ selected, disabled: past }}
                  disabled={past}
                  onPress={() => {
                    onChange(date);
                    setOpen(false);
                  }}
                  style={[styles.cell, styles.day, selected && { backgroundColor: theme.text }, past && styles.off]}>
                  <ThemedText
                    type={date === today ? 'smallBold' : 'small'}
                    style={selected ? { color: theme.background } : null}>
                    {day}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => ({ value: h % 12, label: String(h) }));
const MINUTES = Array.from({ length: 12 }, (_, i) => ({ value: i * 5, label: pad(i * 5) }));
const HALVES = [
  { value: 0, label: 'am' },
  { value: 12, label: 'pm' },
] as const;

/** Hour, minutes, am/pm. Three taps, no typing. `value` is 24-hour "HH:MM" or "". */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (time: string) => void }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [h, m] = value ? value.split(':').map(Number) : [null, null];
  const half = h === null ? 12 : h >= 12 ? 12 : 0;
  const set = (hour12: number, minute: number, nextHalf: number) => onChange(`${pad(hour12 + nextHalf)}:${pad(minute)}`);

  return (
    <View style={styles.field}>
      <FieldButton
        label={label}
        text={value ? formatClock(value) : t.chooseTime}
        icon="clock"
        open={open}
        onPress={() => setOpen(!open)}
      />
      {open ? (
        <View style={[styles.panel, { backgroundColor: theme.background, borderColor: theme.border, borderWidth: 1 }]}>
          <ChipGroup label={t.hour(label)} options={HOURS} value={h === null ? null : h % 12} onChange={(v) => set(v, m ?? 0, half)} />
          <ChipGroup label={t.minutes(label)} options={MINUTES} value={m} onChange={(v) => set((h ?? 12) % 12, v, half)} />
          <ChipGroup
            label={t.half(label)}
            options={HALVES}
            value={h === null ? null : half}
            onChange={(v) => set((h ?? 12) % 12, m ?? 0, v)}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  button: {
    minHeight: 52,
    borderRadius: Radius.control,
    borderWidth: 2,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  panel: { padding: Spacing.three, borderRadius: Radius.surface, gap: Spacing.three },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' },
  day: { borderRadius: Radius.small },
  off: { opacity: 0.3 },
});
