import { useWindowDimensions } from 'react-native';

import { Wide } from '@/constants/theme';

/** True on laptops and landscape tablets. */
export function useWide() {
  return useWindowDimensions().width >= Wide;
}
