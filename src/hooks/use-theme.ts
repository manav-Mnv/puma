import { createContext, use } from 'react';

import { night, Themes, type Theme } from '@/constants/theme';
import { useDarkMode } from '@/hooks/use-dark-mode';

/**
 * Wrap a part of the screen in `<ThemeScope value={Themes.yes}>` to recolour everything inside it.
 * `null` means the look the user chose, light or dark.
 */
export const ThemeScope = createContext<Theme | null>(null);

export function useTheme() {
  const scoped = use(ThemeScope);
  const dark = useDarkMode();
  return scoped ?? (dark ? night : Themes.day);
}
