import { createContext, use } from 'react';

import { night, officeNight, Themes, type Theme } from '@/constants/theme';
import { useDarkMode } from '@/hooks/use-dark-mode';

/**
 * Wrap a part of the screen in `<ThemeScope value={Themes.yes}>` to recolour everything inside it.
 * `null` means the look the user chose, light or dark.
 */
export const ThemeScope = createContext<Theme | null>(null);

/** True beside the staff left menu: the office colours and type sizes. */
export const OfficeLook = createContext(false);

export function useTheme() {
  const scoped = use(ThemeScope);
  const office = use(OfficeLook);
  const dark = useDarkMode();
  if (scoped) return scoped;
  if (office) return dark ? officeNight : Themes.office;
  return dark ? night : Themes.day;
}
