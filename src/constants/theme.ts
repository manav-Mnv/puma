import '@/global.css';

import { Platform } from 'react-native';

// Dye names, not colour names: madder red, indigo ink, turmeric and leaf green are
// the four colours of a patola. See src/lib/design/weave.ts.
export const Colors = {
  light: {
    text: '#1B1446',
    textSecondary: '#5F5A80',
    background: '#FFFFFF',
    backgroundElement: '#F2F1F9',
    backgroundSelected: '#E3E0F3',
    border: '#D9D6EA',
    primary: '#C4123F',
    /** Primary as text: lighter in dark mode, to stay readable. */
    link: '#C4123F',
    onPrimary: '#FFFFFF',
    accent: '#F5B301',
    success: '#0B6B4A',
    successSoft: '#DDF3E9',
    warning: '#7A4B00',
    warningSoft: '#FFEFC7',
    danger: '#B00F2E',
    dangerSoft: '#FCE1E6',
  },
  dark: {
    text: '#F6F4FF',
    textSecondary: '#B7B0DB',
    background: '#120D2E',
    backgroundElement: '#1F1947',
    backgroundSelected: '#322A66',
    border: '#3A3270',
    primary: '#DB2450',
    link: '#FF7F98',
    onPrimary: '#FFFFFF',
    accent: '#F5B301',
    success: '#7FE0B8',
    successSoft: '#123F38',
    warning: '#FFD36B',
    warningSoft: '#44320F',
    danger: '#FF9BAE',
    dangerSoft: '#4C1330',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

// Anek Latin by Ek Type (Mumbai). It has Gujarati and Devanagari siblings, so the
// app can be translated later without changing its voice.
export const FontFamily = {
  400: 'AnekLatin_400Regular',
  500: 'AnekLatin_500Medium',
  600: 'AnekLatin_600SemiBold',
  700: 'AnekLatin_700Bold',
  800: 'AnekLatin_800ExtraBold',
} as const;

export const Fonts = {
  mono: Platform.select({ ios: 'ui-monospace', web: 'var(--font-mono)', default: 'monospace' }),
};

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/** Corners follow size: small controls are tighter than big surfaces. */
export const Radius = { small: 8, control: 14, surface: 22 } as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 72;
export const MaxContentWidth = 800;
export const ReadingWidth = 560;
