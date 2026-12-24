import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';

import { Icon, type IconName } from './icon';
import { ThemedText } from './themed-text';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ButtonProps = PressableProps & {
  label: string;
  /** danger is for actions that can't be undone; plain is a text-only action. */
  variant?: 'primary' | 'secondary' | 'danger' | 'plain';
  icon?: IconName;
  loading?: boolean;
};

export function Button({ label, variant = 'primary', icon, loading, disabled, style, ...rest }: ButtonProps) {
  const theme = useTheme();
  const look = {
    primary: { backgroundColor: theme.primary, color: theme.onPrimary },
    secondary: { backgroundColor: theme.backgroundElement, color: theme.text },
    danger: { backgroundColor: theme.dangerSoft, color: theme.danger },
    plain: { backgroundColor: 'transparent', color: theme.textSecondary },
  }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || loading, busy: loading }}
      disabled={disabled || loading}
      style={(state) => [
        styles.base,
        { backgroundColor: look.backgroundColor },
        state.pressed && styles.pressed,
        disabled && styles.disabled,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={look.color} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={20} color={look.color} /> : null}
          <ThemedText style={[styles.label, { color: look.color }]}>{label}</ThemedText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: Radius.control,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 17, lineHeight: 22, fontWeight: 600, textAlign: 'center', flexShrink: 1 },
  pressed: { transform: [{ scale: 0.98 }], opacity: 0.85 },
  disabled: { opacity: 0.45 },
});
