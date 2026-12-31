import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { strings } from '@/lib/strings';

// The loading page is the same HTML for everyone, so the line on it is chosen here, before it shows.
// The projector page is seen by a whole hall and gets its own.
const PICK_LINE = `document.documentElement.dataset.line=/\\/display\\/?$/.test(location.pathname)?'projector':Math.floor(Math.random()*${strings.common.waiting.length})`;

// The dark look, saved by hooks/use-dark-mode, applied before the first paint. The colour is night.background.
const PICK_LOOK = `try{if(localStorage.getItem('edge.dark')==='1'){document.documentElement.dataset.look='dark';document.querySelector('meta[name="theme-color"]').content='#063B29'}}catch(e){}`;

// While a new version is being published, this page can ask for a script the server does not have. The
// answer is then a web page, which is not a script, so the app never starts. Load the page again after
// 1, 2, 4 and 8 seconds, then stop. Without internet, wait until it is back instead. The count is kept in
// history.state: it survives a reload, works when storage is blocked, and the router replaces it as soon as
// the app starts. Errors after the start are ignored.
const RETRY = `(function(){function failed(e){if(!/\\/_expo\\/static\\/js\\/web\\/entry-/.test(e.filename||e.target.src)||e.filename&&!(e.error instanceof SyntaxError))return;done();var n=history.state&&history.state.retry||0;if(n<4){history.replaceState(Object.assign({},history.state,{retry:n+1}),'');var again=function(){location.reload()};navigator.onLine?setTimeout(again,1000<<n):addEventListener('online',again)}}function done(){removeEventListener('error',failed,true)}addEventListener('error',failed,true);addEventListener('DOMContentLoaded',done)})()`;

// Web document shell: makes EDGE installable (Add to Home Screen) on iPhone and Android.
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />
        <title>EDGE at Parul University</title>
        <meta name="description" content="Campus events, tickets and certificates for Parul University." />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#FFD60A" />
        <link rel="apple-touch-icon" href="/icon-512.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="EDGE" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <script dangerouslySetInnerHTML={{ __html: PICK_LINE }} />
        <script dangerouslySetInnerHTML={{ __html: PICK_LOOK }} />
        <script dangerouslySetInnerHTML={{ __html: RETRY }} />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
