import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useGlobalSearchParams, usePathname, type Href } from 'expo-router';
import { useEffect } from 'react';

const KEY = 'edge.pendingLink';

/** The link worth keeping while someone signs in: a check-in QR or a shared event. */
export function linkToKeep(pathname: string, code?: string): string | null {
  if (/^\/checkin\/[^/]+$/.test(pathname) && code) return `${pathname}?c=${encodeURIComponent(code)}`;
  if (/^\/event\/[^/]+$/.test(pathname)) return pathname;
  return null;
}

export function readPendingLink() {
  return AsyncStorage.getItem(KEY).catch(() => null);
}

/**
 * A signed-out student who scans the projector QR (/checkin/<id>?c=…) or opens a
 * shared event is sent to sign-in. Remember the link and reopen it once they are
 * signed in and onboarded, so nothing is lost.
 */
export function usePendingLink(ready: boolean, signedOut: boolean) {
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ c?: string }>();
  const link = signedOut ? linkToKeep(pathname, params.c) : null;

  useEffect(() => {
    if (link) AsyncStorage.setItem(KEY, link).catch(() => {});
  }, [link]);

  useEffect(() => {
    if (!ready) return;
    readPendingLink().then((saved) => {
      if (!saved) return;
      AsyncStorage.removeItem(KEY).catch(() => {});
      router.replace(saved as Href);
    });
  }, [ready]);
}
