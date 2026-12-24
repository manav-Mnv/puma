import Svg, { Path } from 'react-native-svg';

import type { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// One hand-drawn set on a 24 grid with square joins, to sit with the woven shapes.
const PATHS = {
  explore: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7',
  ticket: 'M3 6h18v4h-2v4h2v4H3v-4h2v-4H3zM14 6v2.5M14 10.8v2.4M14 15.5V18',
  plus: 'M12 5v14M5 12h14',
  user: 'M8 4h8v7H8zM4 21v-6h16v6',
  users: 'M5 5h6v6H5zM2 20v-5h12v5M15 5h4v6h-4M17 15h5v5',
  search: 'M4 4h12v12H4zM16 16l5 5',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3v5M15.5 3v5',
  clock: 'M4 4h16v16H4zM12 8v4.5h4',
  pin: 'M5 3h14v11l-7 7-7-7zM10 7.5h4v4h-4z',
  bell: 'M6 17V8l3-4h6l3 4v9M3 17h18M10 21h4',
  back: 'M14.5 5l-7 7 7 7',
  next: 'M9.5 5l7 7-7 7',
  check: 'M4 12.5l5.5 5.5L20 7',
  close: 'M5 5l14 14M19 5L5 19',
  scan: 'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M7 12h10',
  award: 'M5 3h14v11H5zM8 14v7l4-3 4 3v-7M9 8.5h6',
  share: 'M12 15V3M7.5 7.5L12 3l4.5 4.5M4 12v9h16v-9',
  edit: 'M4 20v-4L16 4l4 4L8 20zM13 7l4 4',
  download: 'M12 3v12M7.5 10.5L12 15l4.5-4.5M4 17v4h16v-4',
  screen: 'M3 4h18v12H3zM12 16v5M7 21h10',
  shield: 'M4 4h16v9l-8 8-8-8zM8.5 11l2.5 2.5 4.5-5',
  exit: 'M14 4H4v16h10M9 12h12M17 8l4 4-4 4',
  gear: 'M8 3h8l5 5v8l-5 5H8l-5-5V8zM9.5 9.5h5v5h-5z',
} as const;

export type IconName = keyof typeof PATHS;

type IconProps = { name: IconName; size?: number; color?: string; themeColor?: ThemeColor; strokeWidth?: number };

export function Icon({ name, size = 22, color, themeColor = 'text', strokeWidth = 2 }: IconProps) {
  const theme = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <Path
        d={PATHS[name]}
        stroke={color ?? theme[themeColor]}
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </Svg>
  );
}
