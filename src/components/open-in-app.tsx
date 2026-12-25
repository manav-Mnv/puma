import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { Button } from './button';

import { readPendingLink } from '@/lib/pending-link';
import { androidAppUrl } from '@/lib/qr-link';
import { strings } from '@/lib/strings';

/** On an Android phone's browser, offers to continue in the installed app. Nothing elsewhere. */
export function OpenInApp({ path }: { path?: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || !/Android/i.test(navigator.userAgent)) return;
    // The saved link is written by the layout as this screen mounts; read it after that.
    const timer = setTimeout(async () => setUrl(androidAppUrl(path ?? (await readPendingLink()) ?? '/')), 300);
    return () => clearTimeout(timer);
  }, [path]);

  if (!url) return null;
  return <Button label={strings.openInApp} variant="secondary" onPress={() => Linking.openURL(url)} />;
}
