import { expect, type Page } from '@playwright/test';
import {
  doubleLetters,
  expectAccessibleInEveryTheme,
  expectToFitEveryWidth,
  findKeyboardProblems,
  findMisfits,
  findSmallTargets,
  test,
} from '@zkpay/ui/browser-checks';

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

  test('an open menu closes when the screen gets wide enough to show it', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 1100 });
    await page.goto('/');
    await openMenu(page);
    await expect(page.locator('#menu:popover-open')).toHaveCount(1);

    await page.setViewportSize({ width: 1100, height: 800 });
    await nextFrame(page);
    await expect(page.locator('#menu:popover-open')).toHaveCount(0);
  });

  test('the last link of the menu is in reach on a phone held sideways', async ({ page }) => {
    await page.setViewportSize({ width: 740, height: 340 });
    await page.goto('/');
    await openMenu(page);
    const lastLink = page.locator('#menu a').filter({ visible: true }).last();
    await lastLink.scrollIntoViewIfNeeded();

    await expect(lastLink).toBeInViewport({ ratio: 1 });
  });

  test('the menu opens below its button, also with letters twice as large', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/');
    await doubleLetters(page);
    await openMenu(page);

    const button = await page.getByRole('button', { name: 'Menu' }).boundingBox();
    const menu = await page.locator('#menu').boundingBox();
    expect(menu?.y).toBeGreaterThanOrEqual((button?.y ?? 0) + (button?.height ?? 0));
  });

  test.describe('on a phone without JavaScript', () => {
    test.use({ viewport: PHONE, javaScriptEnabled: false });

    test('the menu stays out of the way until it is opened', async ({ page }) => {
      await page.goto('/');
      const link = page.locator('#menu a[href^="/"]:not([aria-current])').first();
      const path = (await link.getAttribute('href')) ?? '';
      await expect(link).toBeHidden();

      await openMenu(page);
      await link.click();

      await expect(page).toHaveURL(path);
    });
  });
}

function testScreen({ name, show }: SiteScreen): void {
  test(`${name} is accessible in every theme, on a phone and on a desktop`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await show(page);

    await expectAccessibleInEveryTheme(page);
  });

  test(`everything fits in windows of every width: ${name}`, async ({ page }) => {
    await show(page);

    await expectToFitEveryWidth(page);
  });

  test(`nothing is cut off on a narrow phone with letters twice as large: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await show(page);
    await doubleLetters(page);

    expect(await findMisfits(page)).toEqual([]);
  });

  test(`no table is wider than a narrow phone: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await show(page);
    const cutOff = await page
      .locator('[data-slot="table-container"]')
      .evaluateAll((tables) =>
        tables.filter((table) => table.scrollWidth > table.clientWidth).map((table) => table.getAttribute('aria-label')),
      );

    expect(cutOff).toEqual([]);
  });

  test(`a finger can hit every control of ${name}`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await show(page);

    expect(await findSmallTargets(page)).toEqual([]);
  });

  test(`the Tab key reaches every control of ${name}, and shows where it is`, async ({ page }) => {
    await show(page);

    expect(await findKeyboardProblems(page)).toEqual([]);
  });
}

function testPage(path: string): void {
  testScreen({ name: `the page ${path}`, show: (page) => page.goto(path) });

  test(`the page ${path} loads nothing from elsewhere`, async ({ page, baseURL }) => {
    const elsewhere: string[] = [];
    page.on('request', (request) => {
      if (!request.url().startsWith(`${baseURL ?? ''}/`)) elsewhere.push(request.url());
    });
    await page.goto(path, { waitUntil: 'networkidle' });

    expect(elsewhere).toEqual([]);
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test(`the page ${path} shows its text and no button that needs it`, async ({ page }) => {
      await page.goto(path);

      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Copy' })).toHaveCount(0);
    });
  });
}

/** `states` are what a page looks like after a click, or after an answer from the network. */
export function testSite(paths: readonly string[], states: readonly SiteScreen[] = []): void {
  test('a link to the site has a picture to show in a chat', async ({ page, request }) => {
    await page.goto('/');
    const url = await page.locator('meta[property="og:image"]').getAttribute('content');
    const picture = await request.get(new URL(url ?? '').pathname);

    expect(picture.status()).toBe(200);
    expect(picture.headers()['content-type']).toBe('image/png');
  });

  test('an address without a page answers 404', async ({ request }) => {
    expect((await request.get('/no-such-page')).status()).toBe(404);
  });

  testMenu();
  for (const path of [...paths, '/404']) testPage(path);
  for (const state of states) testScreen(state);
}
