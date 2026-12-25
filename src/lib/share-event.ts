import { Platform, Share } from 'react-native';

import { WEB_URL } from '@/constants/links';

/** Share sheet on phones, copied link on computers. Resolves to 'copied' when it was copied. */
export async function shareEvent(id: string, title: string): Promise<'shared' | 'copied'> {
  const url = `${WEB_URL}/event/${id}`;
  if (Platform.OS === 'web' && !navigator.share) {
    await navigator.clipboard.writeText(url);
    return 'copied';
  }
  await Share.share(Platform.OS === 'android' ? { message: `${title}\n${url}` } : { title, url, message: title });
  return 'shared';
}
