import { expect, test, type BrowserContext, type Page } from '@playwright/test';

// While a new version is being published, the page and its script can come from different versions.
// The server then answers the script address with a web page (wrangler.jsonc, not_found_handling).

const ENTRY = '**/_expo/static/js/web/entry-*.js';
const RETRIES = 4; // the same number as in src/app/+html.tsx

/** Answers the first `times` requests for the app script with a web page, as the live server does. */
async function breakScript(context: BrowserContext, times: number) {
  let asked = 0;
  await context.route(ENTRY, (route) =>
    ++asked <= times
      ? route.fulfill({ status: 200, contentType: 'text/html', body: '<!DOCTYPE html><html></html>' })
      : route.continue()
  );
  return () => asked;
}

/** Only the running app draws this. The page itself holds the loading screen. */
const started = (page: Page) => page.getByRole('heading', { name: 'Turn up. Collect it.' });

test('a page that got a wrong script starts by itself', async ({ context, page }) => {
  const asked = await breakScript(context, 1);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/sign-in');
  await expect(started(page)).toBeVisible();
  expect(errors).toEqual(["Unexpected token '<'"]);
  expect(asked()).toBe(2);
  await expect(page).toHaveURL(/\/sign-in$/);
  // The count starts again, so the next release can be recovered from too.
  expect(await page.evaluate(() => history.state?.retry)).toBeUndefined();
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
  await page.waitForTimeout(20_000); // longer than the longest wait between two tries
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

test('the saved website still opens without internet', async ({ context, page }) => {
  await page.goto('/sign-in');
  await expect(started(page)).toBeVisible();
  await expect
    .poll(() => page.evaluate(async () => !!(await caches.match('/')) && !!navigator.serviceWorker.controller))
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(started(page)).toBeVisible();
  expect(await page.evaluate(() => history.state?.retry)).toBeUndefined();
});
