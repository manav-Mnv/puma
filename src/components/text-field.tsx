import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Icon, type IconName } from './icon';
import { ThemedText } from './themed-text';

import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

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
          { backgroundColor: theme.backgroundElement, borderColor: focused ? theme.text : theme.backgroundElement },
        ]}>
        {icon ? <Icon name={icon} size={20} themeColor="textSecondary" /> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={theme.textSecondary}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, { color: theme.text }, style]}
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
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: 17, fontFamily: FontFamily[400], outlineWidth: 0 },
});
