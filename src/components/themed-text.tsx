import { use } from 'react';
import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { FontFamily, Fonts, type ThemeColor } from '@/constants/theme';
import { OfficeLook, useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'heading' | 'code';
  themeColor?: ThemeColor;
};

/** Custom fonts need one family per weight on Android, so weight → family here. */
export function fontForWeight(weight: unknown): string {
  const n = weight === 'bold' ? 700 : Number(weight) || 400;
  return FontFamily[n >= 800 ? 900 : n >= 600 ? 700 : n >= 500 ? 500 : 400];
}

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const beside = use(OfficeLook);
  const flat: TextStyle = StyleSheet.flatten([styles[type], beside && office[type], style]);
  const { fontWeight, ...other } = flat;
  return (
    <Text
      style={[
        { color: theme[themeColor ?? 'text'] },
        other,
        other.fontFamily ? null : { fontFamily: fontForWeight(fontWeight) },
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  default: { fontSize: 17, lineHeight: 24, fontWeight: 400 },
  small: { fontSize: 15, lineHeight: 20, fontWeight: 400 },
  smallBold: { fontSize: 15, lineHeight: 20, fontWeight: 700 },
  heading: { fontSize: 21, lineHeight: 24, fontWeight: 900, letterSpacing: -0.7 },
  subtitle: { fontSize: 36, lineHeight: 37, fontWeight: 900, letterSpacing: -1.6 },
  title: { fontSize: 46, lineHeight: 46, fontWeight: 900, letterSpacing: -2.2 },
  code: { fontFamily: Fonts.mono, fontSize: 13, lineHeight: 18 },
});

/** The staff website reads like a desk tool: bigger text, calmer titles. */
const office: Partial<Record<NonNullable<ThemedTextProps['type']>, TextStyle>> = {
  default: { fontSize: 18, lineHeight: 27 },
  small: { fontSize: 16, lineHeight: 23 },
  smallBold: { fontSize: 16, lineHeight: 23 },
  heading: { fontSize: 22, lineHeight: 28, fontWeight: 700, letterSpacing: -0.4 },
  subtitle: { fontSize: 28, lineHeight: 34, letterSpacing: -0.9 },
  title: { fontSize: 40, lineHeight: 46, letterSpacing: -1.6 },
};
