import { use } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from './themed-text';

import { Radius, Spacing } from '@/constants/theme';
import { OfficeLook, useTheme } from '@/hooks/use-theme';

type Option<T> = { value: T; label: string };

type ChipGroupProps<T> = {
  label: string;
  hideLabel?: boolean;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
};

/** Single-select list. The chosen chip is filled, so state never relies on hue alone. */
export function ChipGroup<T extends string | number>({ label, hideLabel, options, value, onChange }: ChipGroupProps<T>) {
  const theme = useTheme();
  const office = use(OfficeLook);

  return (
    <View style={styles.container} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {hideLabel ? null : <ThemedText type="smallBold">{label}</ThemedText>}
      <View style={styles.row}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected, checked: selected }}
              accessibilityLabel={option.label}
              onPress={() => onChange(option.value)}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: selected ? theme.primary : theme.backgroundElement },
                // A staff panel has the chip's own fill, so there it needs an edge.
                office && { borderWidth: 1, borderColor: selected ? theme.primary : theme.fieldBorder },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="small" style={{ fontWeight: 500, color: selected ? theme.onPrimary : theme.text }}>
                {option.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.two },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
  },
  pressed: { opacity: 0.7 },
});
