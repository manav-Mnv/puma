import { WORDMARK, badgeSvg, type Badge } from '@/lib/design/badge';
import { strings } from '@/lib/strings';

const t = strings.common;
const [g, e1, e2, d] = WORDMARK;
const NAME: Badge[] = [e1, d, g, e2];

/** How long the letters take to fall and stack before leaving. */
export const INTRO_MS = 1400;

/** How long the letters take to fall away once the page is ready. */
export const LEAVING_MS = 420;

/**
 * The first thing the website shows: the letters of EDGE drop, stack and hop until the page is ready.
 * It is part of the HTML and is there before any of the app's code. So everything that moves or
 * depends on the screen size is CSS (global.css), and +html.tsx picks the line.
 */
export function LoadingPage({ leaving = false }: { leaving?: boolean }) {
  return (
    <div className={leaving ? 'loading leaving' : 'loading'} role="status" aria-label={leaving ? undefined : t.loading}>
      <div className="loading-lines" aria-hidden>
        {t.waiting.map((line, i) => (
          <p key={line} data-for={i} className={line.length < 18 ? 'short' : undefined}>
            {line}
          </p>
        ))}
        <p data-for="projector">{t.waitingProjector}</p>
        <p className="long">{t.waitingLong}</p>
      </div>
      <div className="loading-word" aria-hidden>
        {NAME.map((badge, i) => (
          <span key={i}>
            <b dangerouslySetInnerHTML={{ __html: badgeSvg(badge) }} />
          </span>
        ))}
      </div>
    </div>
  );
}
