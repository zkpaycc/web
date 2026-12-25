import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PHONE = { width: 360, height: 740 };
const SCREENS = [
  { name: 'phone', ...PHONE },
  { name: 'half screen', width: 960, height: 1000 },
  { name: 'desktop', width: 1280, height: 800 },
];

export async function expectAccessible(page: Page): Promise<void> {
  const withTargetSize = { rules: { 'target-size': { enabled: true } } };
  const { violations } = await new AxeBuilder({ page }).options(withTargetSize).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html ?? ''}`)).toEqual([]);
}

function countCoveredSamples(page: Page): Promise<number> {
  return page.evaluate(() => {
    const isCovered = (button: Element): boolean => {
      const cover = button.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(button.parentElement?.querySelector('code') ?? button);
      return [...text.getClientRects()].some(
        (line) => line.right > cover.left && line.left < cover.right && line.top < cover.bottom && line.bottom > cover.top,
      );
    };
    return [...document.querySelectorAll('.site-copy')].filter(isCovered).length;
  });
}

function countHiddenPixels(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/** What a reader does who sets a larger font in the browser. */
export async function enlargeText(page: Page, fontSize: string): Promise<void> {
  await page.evaluate((size) => {
    document.documentElement.style.fontSize = size;
  }, fontSize);
}

/** The same setting for real, so breakpoints in em follow it too. Only Chromium lets a test do this. */
export async function setBrowserFontSize(page: Page, pixels: number): Promise<void> {
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Page.setFontSizes', { fontSizes: { standard: pixels } });
}

export function testPages(paths: readonly string[]): void {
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

  test('an open menu closes when the screen gets wide enough to show it', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 1100 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.locator('#menu:popover-open')).toHaveCount(1);

    await page.setViewportSize({ width: 1100, height: 800 });
    await expect(page.locator('#menu:popover-open')).toHaveCount(0);
  });

  test('the last link of the menu is in reach on a phone held sideways', async ({ page }) => {
    await page.setViewportSize({ width: 740, height: 340 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Menu' }).click();
    const lastLink = page.locator('#menu a').last();
    await lastLink.scrollIntoViewIfNeeded();

    await expect(lastLink).toBeInViewport({ ratio: 1 });
  });

  test.describe('on a phone without JavaScript', () => {
    test.use({ viewport: PHONE, javaScriptEnabled: false });

    test('the menu stays out of the way until it is opened', async ({ page }) => {
      await page.goto('/');
      const link = page.locator('#menu a[href^="/"]:not([aria-current])').first();
      const path = (await link.getAttribute('href')) ?? '';
      await expect(link).toBeHidden();

      await page.getByRole('button', { name: 'Menu' }).click();
      await link.click();

      await expect(page).toHaveURL(path);
    });
  });

  for (const pagePath of paths) {
    for (const colorScheme of ['light', 'dark'] as const) {
      for (const { name, ...viewport } of SCREENS) {
        test.describe(`${pagePath} in ${colorScheme} on a ${name}`, () => {
          test.use({ colorScheme, viewport });

          test('is accessible, fits the screen and loads nothing from elsewhere', async ({ page, baseURL }) => {
            const problems: string[] = [];
            page.on('console', (message) => {
              if (['error', 'warning'].includes(message.type())) problems.push(message.text());
            });
            page.on('pageerror', (error) => problems.push(error.message));
            page.on('request', (request) => {
              if (!request.url().startsWith(`${baseURL ?? ''}/`)) problems.push(request.url());
            });

            await page.goto(pagePath);

            await expectAccessible(page);
            expect(await countHiddenPixels(page)).toBe(0);
            expect(await countCoveredSamples(page)).toBe(0);
            expect(problems).toEqual([]);
          });
        });
      }
    }

    test.describe(`${pagePath} on a phone`, () => {
      test.use({ viewport: PHONE });

      test('fits the screen with letters twice as large', async ({ page }) => {
        await page.goto(pagePath);
        await enlargeText(page, '200%');

        expect(await countHiddenPixels(page)).toBe(0);
      });
    });

    test.describe(`${pagePath} without JavaScript`, () => {
      test.use({ javaScriptEnabled: false });

      test('shows its text and no copy button', async ({ page }) => {
        await page.goto(pagePath);

        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Copy' })).toHaveCount(0);
      });
    });
  }
}
