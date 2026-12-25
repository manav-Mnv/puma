import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Icon, type IconName } from './icon';
import { ThemedText } from './themed-text';

import { FontFamily, Paint, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Fields stay white on every background, so their text stays dark.
const FIELD_INK = Paint.ink;

type TextFieldProps = TextInputProps & { label: string; hideLabel?: boolean; icon?: IconName; hint?: string };

export function TextField({ label, hideLabel, icon, hint, style, onFocus, onBlur, ...rest }: TextFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.container}>
      {hideLabel ? null : <ThemedText type="smallBold">{label}</ThemedText>}
      <View
        style={[
          styles.box,
          { backgroundColor: theme.card, borderColor: focused ? FIELD_INK : theme.card },
        ]}>
        {icon ? <Icon name={icon} size={20} color={FIELD_INK} /> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor="#6B6B6B"
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, { color: FIELD_INK }, style]}
          {...rest}
        />
      </View>
      {hint ? (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.control,
    borderWidth: 2,
    paddingHorizontal: Spacing.three,
  },
  // The box draws the focus ring, so the browser's own outline would double it.
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: 17, fontFamily: FontFamily[500], outlineWidth: 0 },
});
