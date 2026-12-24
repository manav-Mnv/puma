import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { FontFamily, Fonts, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'heading' | 'code';
  themeColor?: ThemeColor;
};

/** Custom fonts need one family per weight on Android, so weight → family here. */
export function fontForWeight(weight: unknown): string {
  const n = weight === 'bold' ? 700 : Number(weight) || 400;
  const step = Math.min(800, Math.max(400, Math.round(n / 100) * 100));
  return FontFamily[step as keyof typeof FontFamily];
}

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const flat: TextStyle = StyleSheet.flatten([styles[type], style]);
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
  default: { fontSize: 17, lineHeight: 25, fontWeight: 400 },
  small: { fontSize: 15, lineHeight: 21, fontWeight: 400 },
  smallBold: { fontSize: 15, lineHeight: 21, fontWeight: 600 },
  heading: { fontSize: 21, lineHeight: 27, fontWeight: 700, letterSpacing: -0.2 },
  subtitle: { fontSize: 32, lineHeight: 36, fontWeight: 800, letterSpacing: -0.6 },
  title: { fontSize: 46, lineHeight: 47, fontWeight: 800, letterSpacing: -1.2 },
  code: { fontFamily: Fonts.mono, fontSize: 13, lineHeight: 18 },
});
