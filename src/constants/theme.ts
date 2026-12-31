import '@/global.css';

import { Platform } from 'react-native';

/** The six badge paints. Change a colour here and it changes everywhere, icons included (scripts/make-icons.mjs). */
export const Paint = {
  yellow: '#FFD60A',
  ink: '#101010',
  white: '#FFFFFF',
  red: '#FF3B1F',
  blue: '#2340FF',
  pink: '#FF8AD4',
  green: '#00A35C',
} as const;

const day = {
  text: '#101010',
  /** Text inside a field. Fields are `card`, also on screens whose own text is white. */
  ink: '#101010',
  placeholder: '#6B6B6B',
  textSecondary: '#46411F',
  background: '#FFD60A',
  /** Chips, notices and quiet buttons on top of the background. */
  backgroundElement: '#FFE766',
  backgroundSelected: '#FFF1A3',
  /** White surfaces: text fields, sheets, the ticket. */
  card: '#FFFFFF',
  /** Edge of a field that is not in use. */
  fieldBorder: '#FFFFFF',
  border: '#101010',
  primary: '#101010',
  link: '#101010',
  onPrimary: '#FFFFFF',
  accent: '#FF3B1F',
  success: '#00593A',
  successSoft: '#C9F5DD',
  warning: '#5E3500',
  warningSoft: '#FFF1A3',
  danger: '#A3140A',
  dangerSoft: '#FFE2DC',
};
export type Theme = typeof day;
export type ThemeColor = keyof Theme;

/** The dark look: the old green. Chosen in the profile, see hooks/use-dark-mode. */
export const night: Theme = {
  text: '#FDF3DC',
  ink: '#FDF3DC',
  placeholder: '#CFD9C4',
  textSecondary: '#CFD9C4',
  background: '#063B29',
  backgroundElement: '#0D5A3F',
  backgroundSelected: '#14694B',
  card: '#0A4A34',
  fieldBorder: '#8FB5A0',
  border: '#FDF3DC',
  primary: '#F2B552',
  link: '#F2B552',
  onPrimary: '#1D1204',
  accent: '#FF3B1F',
  success: '#B8F2D1',
  successSoft: '#0F6B46',
  warning: '#FFE0A3',
  warningSoft: '#4F4A1C',
  danger: '#FFC3B8',
  dangerSoft: '#6B2A1C',
};

const onColour = (background: string, soft: string): Theme => ({
  ...day,
  text: '#FFFFFF',
  textSecondary: '#FFFFFF',
  background,
  backgroundElement: soft,
  backgroundSelected: soft,
  border: '#FFFFFF',
  primary: '#FFFFFF',
  link: '#FFFFFF',
  onPrimary: '#101010',
});

/** The staff website, beside its left menu: a white desk when light, the same green when dark. */
export const officeNight: Theme = { ...night, border: '#1D6B4D' };

/** The left menu's own colours: the yellow of the app, or a deeper green. */
export const MenuPaint = {
  light: { ground: Paint.yellow, hover: '#FFE766', chosen: Paint.ink, onChosen: Paint.white, ink: Paint.ink },
  dark: { ground: '#02251A', hover: '#0D5A3F', chosen: '#F2B552', onChosen: '#1D1204', ink: '#FDF3DC' },
} as const;

/** `day` is the light look. The others never change: white paper, a camera, a yes, a no. */
export const Themes = {
  day,
  paper: { ...day, background: '#FFFFFF', backgroundElement: '#F1F0EA', backgroundSelected: '#F1F0EA' },
  office: {
    ...day,
    textSecondary: '#55524A',
    background: '#FFFFFF',
    backgroundElement: '#F1F0EA',
    backgroundSelected: '#E9E7DD',
    // Fields and cards must still show on white.
    card: '#F1F0EA',
    fieldBorder: '#7A776D',
    border: '#D9D7CD',
  },
  camera: onColour('#101010', '#2C2C2C'),
  yes: onColour('#007A45', '#00623A'),
  no: onColour('#B8230C', '#961B08'),
} satisfies Record<string, Theme>;

export const FontFamily = {
  400: 'Rubik_400Regular',
  500: 'Rubik_500Medium',
  700: 'Rubik_700Bold',
  900: 'Rubik_900Black',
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
export const Radius = { small: 8, control: 18, surface: 34, pill: 99 } as const;

/** Room for the tab bar, which floats over the page on phones. */
export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 100;
/** From this width up: header instead of tab bar, two columns instead of one. */
export const Wide = 860;
/** The staff left menu. It shows from Wide plus this, so the page beside it stays wide. */
export const MenuWidth = 248;
export const MaxContentWidth = 1160;
export const ReadingWidth = 560;
