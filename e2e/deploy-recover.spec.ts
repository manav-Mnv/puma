import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';

// While a new version is being published, the page and its script can come from different versions.
// The server then answers the script address with a web page (wrangler.jsonc, not_found_handling).

const ENTRY = '**/_expo/static/js/web/entry-*.js';
const RETRIES = 4; // the same number as in src/app/+html.tsx

const ANSWERS = {
  // What the live server sends for a missing file.
  'a web page': (route: Route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!DOCTYPE html><html></html>' }),
  'no answer': (route: Route) => route.abort(),
  'a script with a bug': (route: Route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: 'throw new Error("bug")' }),
};

/** Gives a wrong answer to the first `times` requests for the app script. Returns how many were made. */
async function breakScript(context: BrowserContext, times: number, answer: keyof typeof ANSWERS = 'a web page') {
  let asked = 0;
  await context.route(ENTRY, (route) => (++asked <= times ? ANSWERS[answer](route) : route.continue()));
  return () => asked;
}

/** Only the running app draws this. The page itself holds the loading screen. */
const started = (page: Page) => page.getByRole('heading', { name: 'Turn up. Collect it.' });

/** Opens the website and waits until public/sw.js has saved it. */
async function openSaved(page: Page) {
  await page.goto('/sign-in');
  await expect(started(page)).toBeVisible();
  await expect
    .poll(() => page.evaluate(async () => !!(await caches.match('/')) && !!navigator.serviceWorker.controller))
    .toBe(true);
}

/** Leaves the page saved without its script. */
const forgetScript = (page: Page) =>
  page.evaluate(async () => {
    const cache = await caches.open((await caches.keys())[0]);
    const scripts = (await cache.keys()).filter(({ url }) => url.includes('/entry-'));
    await Promise.all(scripts.map((script) => cache.delete(script)));
    return scripts.length;
  });

/** Playwright's own offline switch and routes do not reach the worker, so change its fetch as well. */
async function setInternet(context: BrowserContext, internet: 'on' | 'off' | 'wrong script once' | 'new version') {
  await context.serviceWorkers()[0].evaluate((mode) => {
    const worker = self as unknown as { fetch: typeof fetch; realFetch?: typeof fetch };
    const real = (worker.realFetch ??= worker.fetch.bind(self));
    let wrong = mode === 'wrong script once';
    worker.fetch = async (request, init) => {
      if (mode === 'off') throw new TypeError('no internet');
      if (wrong && (request as Request).url?.includes('/entry-')) {
        wrong = false;
        return new Response('<!DOCTYPE html><html></html>', { headers: { 'content-type': 'text/html' } });
      }
      // Only the worker asks for the home page like this. The new version has a script with a new name.
      if (mode === 'new version' && request === '/') {
        const html = await (await real('/')).text();
        return new Response(html.replace(/entry-\w+\.js/g, 'entry-new.js'), { headers: { 'content-type': 'text/html' } });
      }
      return real(request, init);
    };
  }, internet);
  await context.setOffline(internet === 'off');
}

for (const answer of ['a web page', 'no answer'] as const) {
  test(`a page that got ${answer} for its script starts by itself`, async ({ context, page }) => {
    const asked = await breakScript(context, 1, answer);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/sign-in');
    await expect(started(page)).toBeVisible();
    expect(errors).toEqual(answer === 'a web page' ? ["Unexpected token '<'"] : []);
    expect(asked()).toBe(2);
    await expect(page).toHaveURL(/\/sign-in$/);
    // The count starts again, so the next release can be recovered from too.
    expect(await page.evaluate(() => history.state?.retry)).toBeUndefined();
  });
}

test('a visitor with the saved website recovers from a wrong script', async ({ context, page }) => {
  await openSaved(page);
  expect(await forgetScript(page)).toBe(1);
  await setInternet(context, 'wrong script once');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.reload();
  await expect(started(page)).toBeVisible();
  expect(errors).toEqual(["Unexpected token '<'"]);
});

test('a script that keeps failing does not reload the page forever', async ({ context, page }) => {
  const asked = await breakScript(context, Infinity);
  // Some private windows block storage. The limit must hold there too.
  await context.addInitScript(() => {
    for (const name of ['sessionStorage', 'localStorage']) {
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
    }
  });

  await page.goto('/sign-in');
  await expect.poll(asked, { timeout: 40_000 }).toBe(1 + RETRIES);
  await page.waitForTimeout(10_000); // longer than the longest wait between two tries
  expect(asked()).toBe(1 + RETRIES);
});

test('an error after the app has started does not reload the page', async ({ context, page }) => {
  const asked = await breakScript(context, 0);
  await page.goto('/sign-in');
  await expect(started(page)).toBeVisible();
  await page.evaluate(() => {
    const filename = document.querySelector<HTMLScriptElement>('script[src*="/entry-"]')!.src;
    window.dispatchEvent(new ErrorEvent('error', { filename, error: new SyntaxError('late') }));
  });
  await page.waitForTimeout(3_000);
  expect(asked()).toBe(1);
});

test('a script that loads but has a bug does not reload the page', async ({ context, page }) => {
  const asked = await breakScript(context, Infinity, 'a script with a bug');
  await page.goto('/sign-in');
  await page.waitForTimeout(3_000);
  expect(asked()).toBe(1);
});

test('the saved website still opens without internet', async ({ context, page }) => {
  await openSaved(page);
  await setInternet(context, 'off');
  await page.reload();
  await expect(started(page)).toBeVisible();
  expect(await page.evaluate(() => history.state?.retry)).toBeUndefined();
});

test('without internet and without the script, the page waits for the internet and then starts', async ({ context, page }) => {
  await openSaved(page);
  expect(await forgetScript(page)).toBe(1);
  await setInternet(context, 'off');
  let loads = 0;
  page.on('load', () => loads++);
  await page.reload();
  await page.waitForTimeout(4_000);
  expect(loads).toBe(1);
  await setInternet(context, 'on');
  await expect(started(page)).toBeVisible();
});

test('a version published during a visit does not break the saved website', async ({ context, page }) => {
  await openSaved(page);
  await setInternet(context, 'new version');
  await page.reload();
  await expect(started(page)).toBeVisible();
  await page.waitForTimeout(2_000); // the worker saves after the page has started
  await setInternet(context, 'off');
  await page.reload();
  await expect(started(page)).toBeVisible();
});

test('many newer files do not push out the script of the saved website', async ({ context, page }) => {
  await openSaved(page);
  const font = await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys())[0]);
    const url = (await cache.keys()).map((key) => key.url).find((key) => key.endsWith('.ttf'))!;
    await cache.delete(url);
    for (let i = 0; i < 80; i++) await cache.put(`/assets/newer-${i}.png`, new Response('x'));
    await fetch(url); // the worker saves this one and removes the oldest files
    return url;
  });
  const saved = () => page.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).map((key) => key.url));
  await expect.poll(async () => (await saved()).some((url) => url.endsWith('/newer-0.png'))).toBe(false);
  expect(await saved()).toContain(font);
  await setInternet(context, 'off');
  await page.reload();
  await expect(started(page)).toBeVisible();
});
