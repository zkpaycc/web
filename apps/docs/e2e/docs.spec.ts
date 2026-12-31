import { expect, type Locator, type Page } from '@playwright/test';
import { testSite } from '@zkpay/site/browser-tests';
import { measureLayoutShift, test } from '@zkpay/ui/browser-checks';
import { readGuides } from '../src/guides.ts';
import { failApiDocument, serveApiDocument } from './api-document.ts';

const LIST_PAYMENTS = '/api#get-v2-payments';

async function search(page: Page, words: string): Promise<void> {
  await serveApiDocument(page);
  await page.getByRole('button', { name: 'Search the docs' }).click();
  await page.getByRole('combobox').fill(words);
  await expect(page.getByRole('option').first()).toBeVisible();
}

async function openReference(page: Page, path: string): Promise<void> {
  await serveApiDocument(page);
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'List payments' })).toBeVisible();
}

testSite(
  ['/', ...readGuides().map((guide) => guide.path)],
  [
    { name: 'the API reference', show: (page) => openReference(page, '/api') },
    { name: 'one route of the API reference', show: (page) => openReference(page, LIST_PAYMENTS) },
    {
      name: 'the search',
      show: async (page) => {
        await page.goto('/webhooks');
        await search(page, 'signature');
      },
    },
    {
      name: 'the API reference that cannot load',
      show: async (page) => {
        await failApiDocument(page);
        await page.goto('/api');
        await expect(page.getByRole('alert')).toBeVisible();
      },
    },
  ],
);

test('a reader can copy a sample and a whole page as Markdown', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Only Chromium lets a test read the clipboard');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);

  async function copyWith(button: Locator): Promise<string> {
    await button.click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
    return page.evaluate(() => navigator.clipboard.readText());
  }

  await page.goto('/');
  expect(await copyWith(page.getByRole('button', { name: 'Copy', exact: true }).first())).toMatch(
    /^curl https:\/\/api\.zkpay\.cc\/v2\/payments [\s\S]*\}'$/,
  );

  await page.goto('/webhooks');
  expect(await copyWith(page.getByRole('button', { name: 'Copy page' }))).toMatch(/^# Receive webhooks\n/);
});

test('a sample still reads from left to right when a browser translates the page into Arabic', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
  });

  await expect(page.locator('[data-slot="code-block"] code').first()).toHaveCSS('direction', 'ltr');
});

test('the list of sections leads to a section on a phone and a desktop, and nothing covers its heading', async ({
  page,
}) => {
  for (const { device, ...viewport } of [
    { device: 'a phone', width: 375, height: 740 },
    { device: 'a desktop', width: 1280, height: 800 },
  ]) {
    await test.step(device, async () => {
      await page.setViewportSize(viewport);
      await page.goto('/webhooks');
      const contents = page.getByText('On this page').locator('visible=true');
      if (device === 'a phone') await contents.click();
      await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Retries' }).click();

      const heading = page.getByRole('heading', { name: 'Retries' });
      await expect(heading).toBeInViewport();
      const isOnTop = await heading.evaluate((element) => {
        const { left, top } = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(left + 1, top + 1));
      });
      expect(isOnTop).toBe(true);
    });
  }
});

test('nothing moves while the API reference loads on a phone or a desktop', async ({
  page,
  browser,
  browserName,
  baseURL,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium measures it');

  await test.step('a phone', async () => {
    await page.setViewportSize({ width: 375, height: 740 });
    const readShift = await measureLayoutShift(page);
    await openReference(page, '/api');

    const { score, moved } = await readShift();
    expect(score, moved.join('\n')).toBeLessThan(0.05);
  });

  await test.step('a desktop', async () => {
    const context = await browser.newContext({
      ...(baseURL === undefined ? {} : { baseURL }),
      viewport: { width: 1280, height: 800 },
    });
    try {
      const desktopPage = await context.newPage();
      const readShift = await measureLayoutShift(desktopPage);
      await openReference(desktopPage, '/api');

      const { score, moved } = await readShift();
      expect(score, moved.join('\n')).toBeLessThan(0.05);
    } finally {
      await context.close();
    }
  });
});

test('a link to a route shows that route', async ({ page }) => {
  await openReference(page, '/api#post-v2-payments');

  await expect(page.getByRole('heading', { name: 'Create a payment' })).toBeInViewport();
});

test('the search closes the open menu, finds a guide and a route, and is used without a mouse', async ({ page }) => {
  await serveApiDocument(page);

  await test.step('closes the open menu', async () => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto('/webhooks');
    await page.getByRole('button', { name: 'Menu' }).click();

    await page.keyboard.press('/');

    await expect(page.getByRole('combobox')).toBeFocused();
    await expect(page.locator('[popover]')).toBeHidden();
  });

  await test.step('finds a guide and a route', async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.keyboard.press('/');
    await page.getByRole('combobox').fill('list payments');
    await expect(page.getByRole('option', { name: /List payments/ })).toBeVisible();

    await page.getByRole('combobox').fill('held');
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL('/payment-statuses#when-the-money-is-held');
  });
});

test('pressing the search key again while the search loads opens it once', async ({ page }) => {
  await serveApiDocument(page);
  await page.route(/mount-search/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  await page.goto('/');
  await page.keyboard.press('/');
  await page.keyboard.press('/');
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.keyboard.press('Escape');

  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the language of a sample stays chosen on the next page', async ({ page }) => {
  await page.goto('/quickstart');
  await page.getByRole('radio', { name: 'TypeScript' }).first().check();
  await expect(page.getByRole('radio', { name: 'TypeScript', checked: true })).toHaveCount(2);
  await expect(page.getByText('curl https://api.zkpay.cc/v2/payments \\')).toBeHidden();

  await page.goto('/amounts');

  await expect(page.getByRole('radio', { name: 'TypeScript' }).first()).toBeChecked();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a guide can be read, its languages switched and the next page opened', async ({ page }) => {
    await page.goto('/webhooks');
    await expect(page.getByRole('heading', { level: 1, name: 'Receive webhooks' })).toBeVisible();

    await page.getByRole('radio', { name: 'Python' }).check();
    await expect(page.getByText('def is_from_zkpay')).toBeVisible();
    await expect(page.getByText('func IsFromZkpay')).toBeHidden();

    await page.getByRole('navigation', { name: 'Reference' }).getByRole('link', { name: 'Error codes' }).click();
    await expect(page).toHaveURL('/errors');
  });
});

const WIDE_WINDOWS = [1024, 1440, 1920];

async function edgesOf(locator: Locator): Promise<{ readonly left: number; readonly right: number }> {
  const { left, right } = await locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const box = element.getBoundingClientRect();
    return { left: range.getBoundingClientRect().left, right: box.right };
  });
  return { left: Math.round(left), right: Math.round(right) };
}

function countLines(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getClientRects().length;
  });
}

test('the header, the menu and the page share their edges in wide windows', async ({ page }) => {
  await page.goto('/');
  const header = page.getByRole('banner');
  const menuLink = page.getByRole('navigation', { name: 'Get started' }).getByRole('link', { name: 'Overview' });
  const cards = page.getByRole('main').getByRole('list').last();

  for (const width of WIDE_WINDOWS) {
    await test.step(`${String(width)}px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      const logo = await edgesOf(header.getByRole('link', { name: 'zkpay' }));
      const guides = await edgesOf(header.getByRole('link', { name: 'Guides' }));
      const title = await edgesOf(page.getByRole('heading', { level: 1 }));
      const dashboard = await edgesOf(header.getByRole('link', { name: 'Dashboard' }));

      expect((await edgesOf(menuLink)).left).toBe(logo.left);
      expect(title.left).toBe(guides.left);
      expect(await countLines(header.getByRole('link', { name: 'API reference' }))).toBe(1);
      expect((await edgesOf(cards)).right).toBe(dashboard.right);
      expect((await edgesOf(page.getByRole('main').locator('footer'))).right).toBe(dashboard.right);
    });
  }
});
