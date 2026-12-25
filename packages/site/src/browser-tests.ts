import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const SCREENS = [
  { name: 'phone', width: 360, height: 740 },
  { name: 'half screen', width: 960, height: 1000 },
  { name: 'desktop', width: 1280, height: 800 },
];

export async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze();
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

export function testPages(paths: readonly string[]): void {
  test('a link to the site has a picture to show in a chat', async ({ page, request }) => {
    await page.goto(paths[0] ?? '/');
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
    await page.goto(paths[0] ?? '/');
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.locator('#menu:popover-open')).toHaveCount(1);

    await page.setViewportSize({ width: 1100, height: 800 });
    await expect(page.locator('#menu:popover-open')).toHaveCount(0);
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
            const overflow = await page.evaluate(
              () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
            );

            await expectAccessible(page);
            expect(overflow).toBe(0);
            expect(await countCoveredSamples(page)).toBe(0);
            expect(problems).toEqual([]);
          });
        });
      }
    }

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
