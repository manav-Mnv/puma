import { useWindowDimensions } from 'react-native';

import { Wide } from '@/constants/theme';

/** True on laptops and landscape tablets. `beside` is room taken by something next to the page. */
export function useWide(beside = 0) {
  return useWindowDimensions().width >= Wide + beside;
}
