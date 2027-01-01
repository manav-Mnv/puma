import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from './icon';
import { ThemedText } from './themed-text';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type CheckboxProps = { label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void };

export function Checkbox({ label, checked, disabled, onChange }: CheckboxProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      // The web does not read accessibilityState.
      aria-checked={checked}
      aria-disabled={disabled}
      disabled={disabled}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={[styles.row, disabled && styles.disabled]}>
      <View
        style={[styles.box, { borderColor: theme.text, backgroundColor: checked ? theme.text : 'transparent' }]}>
        {checked ? <Icon name="check" size={18} color={theme.onPrimary} strokeWidth={3} /> : null}
      </View>
      <ThemedText type="small" style={styles.label}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 44 },
  box: {
    width: 28,
    height: 28,
    borderRadius: Radius.small,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flex: 1 },
  disabled: { opacity: 0.5 },
});
