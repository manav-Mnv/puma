import { createContext, use } from 'react';

import { Themes, type Theme } from '@/constants/theme';

/** Wrap a part of the screen in `<ThemeScope value={Themes.yes}>` to recolour everything inside it. */
export const ThemeScope = createContext<Theme>(Themes.day);

export function useTheme() {
  return use(ThemeScope);
}
