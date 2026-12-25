import { WEB_URL } from '@/constants/links';

const ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const PATHS = [
  new RegExp(`^/checkin/${ID}\\?c=[0-9a-z]{4,64}$`, 'i'),
  new RegExp(`^/event/${ID}$`, 'i'),
  /^\/verify\/EDGE-[0-9A-Z]{4,32}$/i,
];

/**
 * Turns a scanned EDGE QR into a screen inside the app. Anything that is not an
 * EDGE check-in, event or certificate link returns null, so a poster with a
 * hostile QR can never send a student somewhere else.
 */
export function appPathFromQr(text: string): string | null {
  const value = text.trim();
  const path = value.startsWith(`${WEB_URL}/`)
    ? value.slice(WEB_URL.length)
    : value.startsWith('edgepu://')
      ? `/${value.slice('edgepu://'.length).replace(/^\/+/, '')}`
      : null;
  return path && PATHS.some((p) => p.test(path)) ? path : null;
}

/**
 * Android only: opens the installed EDGE app at `path`, or stays on the website if
 * the app isn't installed. Works even where the system hasn't verified our links.
 */
export function androidAppUrl(path: string): string {
  const fallback = encodeURIComponent(`${WEB_URL}${path}`);
  return `intent://${path.replace(/^\//, '')}#Intent;scheme=edgepu;package=com.edgeparul.app;S.browser_fallback_url=${fallback};end`;
}
