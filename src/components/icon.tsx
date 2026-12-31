import Svg, { Path } from 'react-native-svg';

import type { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// One hand-drawn set on a 24 grid with round ends, like the drawings on the badges.
const PATHS = {
  explore: 'M4 11a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M20 20l-4-4',
  ticket: 'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z',
  plus: 'M12 5v14M5 12h14',
  pile: 'M3.4 17a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0M13.4 17a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0M8.4 8a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0',
  user: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4.5 20c.6-4 3.7-6 7.5-6s6.9 2 7.5 6',
  users: 'M5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0M2 19c.5-3.5 3-5.5 6.5-5.500s6 2 6.5 5.500M15 4.800a3.5 3.5 0 0 1 0 6.400M18 14c2.3.7 3.7 2.5 4 5',
  search: 'M4 11a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M20 20l-4-4',
  calendar: 'M6 5.500h12a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7.500a2 2 0 0 1 2-2zM4 10.500h16M8.5 3.500v3.500M15.5 3.500v3.5',
  clock: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0M12 7.500V12l3 2',
  pin: 'M12 21c4.5-4.3 7-7.7 7-11a7 7 0 0 0-14 0c0 3.3 2.5 6.7 7 11zM9.8 10a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.5 1.500h-15zM10 21h4',
  moon: 'M20 14.500A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.500z',
  back: 'M14 5l-7 7 7 7',
  next: 'M10 6l6 6-6 6',
  check: 'M4.5 12.500l5 5L20 7',
  close: 'M6 6l12 12M18 6L6 18',
  scan: 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 12h8',
  award: 'M6 9a6 6 0 1 0 12 0a6 6 0 1 0 -12 0M8.5 14.500L7 21l5-2.500L17 21l-1.5-6.5',
  share: 'M12 15V4M8 7.500L12 3.500l4 4M5 12.500V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.5',
  edit: 'M4.5 19.500l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.500z',
  download: 'M12 4v11M8 11.500l4 4 4-4M5 19.500h14',
  screen: 'M5 4.500h14a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6.500a2 2 0 0 1 2-2zM12 16v4M8 20h8',
  shield: 'M12 3l7.5 2.500V11c0 4.5-3 8-7.5 10-4.5-2-7.5-5.5-7.5-10V5.500zM8.5 11.500l2.5 2.5 4.5-5',
  exit: 'M13 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6M10 12h10M16.5 8.500L20 12l-3.5 3.5',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
} as const;

export type IconName = keyof typeof PATHS;

type IconProps = { name: IconName; size?: number; color?: string; themeColor?: ThemeColor; strokeWidth?: number };

export function Icon({ name, size = 22, color, themeColor = 'text', strokeWidth = 2.4 }: IconProps) {
  const theme = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <Path
        d={PATHS[name]}
        stroke={color ?? theme[themeColor]}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
