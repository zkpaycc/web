import { expect, type Page } from '@playwright/test';
import { checkScreen, doubleLetters, test } from '@zkpay/ui/browser-checks';

const PHONE = { width: 360, height: 740 };

export interface SiteScreen {
  readonly name: string;
  readonly show: (page: Page) => Promise<unknown>;
}

/** A page hears about its new size when the browser draws it, which takes WebKit seconds on a busy machine. */
function nextFrame(page: Page): Promise<void> {
  return page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve();
        });
      }),
  );
}

function testMenu(): void {
  const openMenu = (page: Page): Promise<void> => page.getByRole('button', { name: 'Menu' }).click();

  test('menu closes on wide screens, stays reachable in landscape, and opens below its button when zoomed', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 800, height: 1100 });
    await page.goto('/');
    await openMenu(page);
    await expect(page.locator('#menu:popover-open')).toHaveCount(1);

    await page.setViewportSize({ width: 1100, height: 800 });
    await nextFrame(page);
    await expect(page.locator('#menu:popover-open')).toHaveCount(0);

    await page.setViewportSize({ width: 740, height: 340 });
    await openMenu(page);
    const lastLink = page.locator('#menu a').filter({ visible: true }).last();
    await lastLink.scrollIntoViewIfNeeded();
    await expect(lastLink).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');

    await page.setViewportSize({ width: 320, height: 740 });
    await doubleLetters(page);
    await openMenu(page);
    const button = await page.getByRole('button', { name: 'Menu' }).boundingBox();
    const menu = await page.locator('#menu').boundingBox();
    expect(menu?.y).toBeGreaterThanOrEqual((button?.y ?? 0) + (button?.height ?? 0));
  });
}

function testNoJs(paths: readonly string[]): void {
  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('every page renders text and the phone menu navigates cleanly', async ({ page }) => {
      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
        await expect(page.getByRole('button', { name: 'Copy' }), path).toHaveCount(0);
      }

      await page.setViewportSize(PHONE);
      await page.goto('/');
      const link = page.locator('#menu a[href^="/"]:not([aria-current])').first();
      const target = (await link.getAttribute('href')) ?? '';
      await expect(link).toBeHidden();

      await page.getByRole('button', { name: 'Menu' }).click();
      await link.click();

      await expect(page).toHaveURL(target);
    });
  });
}

function testScreen({ name, show }: SiteScreen): void {
  test(name, async ({ page }) => {
    await show(page);
    await checkScreen(page, { tablesFitPhone: true, doubleLetters: true });
  });
}

function testPage(path: string): void {
  test(`the page ${path}`, async ({ page, baseURL }) => {
    const elsewhere: string[] = [];
    page.on('request', (request) => {
      if (!request.url().startsWith(`${baseURL ?? ''}/`)) elsewhere.push(request.url());
    });
    await page.goto(path, { waitUntil: 'networkidle' });

    await checkScreen(page, {
      tablesFitPhone: true,
      doubleLetters: true,
      beforeResize: () => {
        expect(elsewhere).toEqual([]);
        return Promise.resolve();
      },
    });
  });
}

/** `states` are what a page looks like after a click, or after an answer from the network. */
export function testSite(paths: readonly string[], states: readonly SiteScreen[] = []): void {
  test('site metadata serves an og:image and answers 404 for unknown routes', async ({
    page,
    request,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Static HTTP responses are identical across engines');
    await page.goto('/');
    const url = await page.locator('meta[property="og:image"]').getAttribute('content');
    const picture = await request.get(new URL(url ?? '').pathname);
    expect(picture.status()).toBe(200);
    expect(picture.headers()['content-type']).toBe('image/png');
    expect((await request.get('/no-such-page')).status()).toBe(404);
  });

  test('the theme that a reader chose is there before the next page is drawn', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Switch between light and dark' }).click();
    await page.goto(paths[1] ?? '/404', { waitUntil: 'commit' });
    await page.waitForFunction(() => performance.getEntriesByType('paint').length > 0);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  testMenu();
  testNoJs([...paths, '/404']);
  for (const path of [...paths, '/404']) testPage(path);
  for (const state of states) testScreen(state);
}
