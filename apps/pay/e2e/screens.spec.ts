import { expect, type Locator, type Page } from '@playwright/test';
import { SUPPORTED_LOCALES, englishMessages, loadMessages, localeDirection } from '@zkpay/i18n';
import { getSnapshot } from '@zkpay/registry';
import { checkScreen, doubleLetters, findMisfits, measureLayoutShift, pressTab, test } from '@zkpay/ui/browser-checks';
import { paymentAnswer } from '../test/payment-answer.ts';
import { mockNetworks } from './network.ts';
import { PAYMENTS, SCREENS, WITH_ZKPAY, shownAddress } from './screens.ts';

const { usdc } = PAYMENTS;
const NARROW_PHONE = { width: 320, height: 740 };
const FORWARD_PAGE = { path: `/x/${usdc.id}#area=forward`, title: 'Forward this payment' };
/** Its status comes from zkpay after the first paint and pushes the pay card down. */
const OPENS_WITH_NEWS = 'a payment that is partly paid';

async function findEnglish(page: Page): Promise<readonly string[]> {
  const texts = await page.evaluate(() => {
    const isForReaders = (element: Element | null): boolean =>
      element !== null && element.closest('[dir="ltr"], [lang="en"], bdi, script, style') === null;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found = [document.title];
    while (walker.nextNode() !== null) {
      const { parentElement, textContent } = walker.currentNode;
      if (isForReaders(parentElement)) found.push(textContent ?? '');
    }
    for (const element of document.querySelectorAll('[aria-label], [placeholder], [title], [alt]')) {
      for (const name of ['aria-label', 'placeholder', 'title', 'alt']) found.push(element.getAttribute(name) ?? '');
    }
    return found;
  });
  const names = getSnapshot().networks.map(({ name }) => name);
  const withoutNames = (text: string): string => names.reduce((rest, name) => rest.replaceAll(name, '#'), text);
  return texts.filter((text) => /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(withoutNames(text)));
}

function isReadFromTheLeft(amount: Locator): Promise<boolean> {
  return amount.evaluate(({ firstChild: letters }) => {
    const text = letters?.textContent ?? '';
    const range = document.createRange();
    const leftOf = (letter: RegExp): number => {
      if (letters === null) return Number.NaN;
      const index = text.search(letter);
      range.setStart(letters, index);
      range.setEnd(letters, index + 1);
      return range.getBoundingClientRect().left;
    };
    return leftOf(/\d/) < leftOf(/[A-Z]/);
  });
}

function findCrookedValues(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const startsOfLines = (value: Element): readonly number[] => {
      const letters = document.createTreeWalker(value, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const starts: number[] = [];
      let bottom = -Infinity;
      while (letters.nextNode() !== null) {
        range.selectNodeContents(letters.currentNode);
        for (const box of range.getClientRects()) {
          if (box.width === 0 || (box.top + box.bottom) / 2 < bottom) continue;
          starts.push(box.left);
          ({ bottom } = box);
        }
      }
      return starts;
    };
    return [...document.querySelectorAll('[data-slot="copy-value"]')]
      .filter((value) => {
        const starts = startsOfLines(value);
        return Math.max(...starts) - Math.min(...starts) > 2;
      })
      .map(({ textContent }) => textContent);
  });
}

test.describe('English screens', () => {
  for (const { name, show } of SCREENS) {
    test(name, async ({ page }) => {
      await show(page, englishMessages);
      await checkScreen(page, { singlePrimaryAction: true, doubleLetters: true });
    });
  }
});

for (const locale of SUPPORTED_LOCALES.filter((code) => code !== 'en')) {
  test.describe(`${locale} screens`, () => {
    test.use({ locale, viewport: NARROW_PHONE });
    const direction = localeDirection(locale);

    for (const { name, show } of SCREENS) {
      test(name, async ({ page }) => {
        await show(page, await loadMessages(locale));

        await expect(page.locator('html')).toHaveAttribute('dir', direction);
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        expect(await findEnglish(page)).toEqual([]);
        if (direction === 'rtl') {
          expect(await findCrookedValues(page)).toEqual([]);
        }

        await doubleLetters(page);
        expect(await findMisfits(page)).toEqual([]);
      });
    }
  });
}

test.describe('layout shift while loading', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium measures it');

  for (const { name, show } of SCREENS.filter(({ name, isFirstView }) => isFirstView && name !== OPENS_WITH_NEWS)) {
    test(name, async ({ page, browser, baseURL }) => {
      await test.step('a phone', async () => {
        await page.setViewportSize({ width: 375, height: 740 });
        const readShift = await measureLayoutShift(page);
        await show(page, englishMessages);

        const { score, moved } = await readShift();
        expect(score, moved.join('\n')).toBeLessThan(0.05);
      });

      await test.step('a desktop', async () => {
        const context = await browser.newContext({
          ...(baseURL === undefined ? {} : { baseURL }),
          viewport: { width: 1280, height: 900 },
        });
        try {
          const desktopPage = await context.newPage();
          const readShift = await measureLayoutShift(desktopPage);
          await show(desktopPage, englishMessages);

          const { score, moved } = await readShift();
          expect(score, moved.join('\n')).toBeLessThan(0.05);
        } finally {
          await context.close();
        }
      });
    });
  }
});

test('the skip link stays hidden until focused, preserves routes, shows main at top, and lets Tab continue after click', async ({
  page,
}) => {
  async function open({ path, title }: typeof FORWARD_PAGE): Promise<void> {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await mockNetworks(page);
    await page.goto('about:blank');
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  }

  async function skipToContent(): Promise<void> {
    await pressTab(page);
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeInViewport();
    await page.keyboard.press('Enter');
  }

  await test.step('hidden until Tab, keeps forward page open, and continues after click', async () => {
    await open(FORWARD_PAGE);
    const address = page.url();
    await expect(page.getByRole('link', { name: 'Skip to main content' })).not.toBeInViewport();

    await skipToContent();
    await expect(page.getByRole('heading', { level: 1, name: FORWARD_PAGE.title })).toBeVisible();
    expect(page.url()).toBe(address);
    await pressTab(page);
    await expect(page.locator('main :focus')).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Back to the record' })).toBeFocused();

    await page.getByRole('heading', { name: 'Without a browser wallet' }).click();
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Copy command' })).toBeFocused();
  });

  await test.step('shows main from top in a small window without an outline ring', async () => {
    await page.setViewportSize({ width: 320, height: 180 });
    await open(FORWARD_PAGE);
    await skipToContent();

    const main = page.locator('main');
    expect((await main.boundingBox())?.y).toBeCloseTo(0, 0);
    await expect(main).toHaveCSS('outline-style', 'none');
  });

  await test.step('keeps hash-routed checkout open', async () => {
    const checkout = { path: `/#/p/${usdc.id}`, title: 'Send 25.00 USDC' };
    await page.setViewportSize({ width: 1280, height: 720 });
    await open(checkout);
    const address = page.url();

    await skipToContent();
    await pressTab(page);

    await expect(page.locator('main :focus')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1, name: checkout.title })).toBeVisible();
    expect(page.url()).toBe(address);
  });
});

test('a page that the reader opens starts at its top, for the keyboard too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 500 });
  await mockNetworks(page);
  await page.goto('/x');

  await page.getByRole('link', { name: 'Open merchant mode' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Merchant mode' })).toBeInViewport();
  await expect(page.locator('main')).toBeFocused();
  await pressTab(page);
  await expect(page.getByRole('link', { name: 'Leave merchant mode' })).toBeFocused();
});

test('header aligns on narrow phones in every language, short page footer sits at bottom, and amounts stay whole in headings', async ({
  page,
  browser,
}) => {
  await test.step('header is one line on the narrowest phone in every supported locale', async () => {
    for (const locale of SUPPORTED_LOCALES) {
      const context = await browser.newContext({ locale, viewport: NARROW_PHONE });
      const localePage = await context.newPage();
      try {
        await localePage.goto(new URL('/x', page.url() === 'about:blank' ? 'http://127.0.0.1:4173' : page.url()).href);
        const settings = localePage.getByRole('banner').getByRole('button');
        await expect(settings).toBeVisible();
        const logo = localePage.getByRole('banner').getByRole('link').first();
        const middleOf = async (element: Locator): Promise<number> => {
          const { y = 0, height = 0 } = (await element.boundingBox()) ?? {};
          return y + height / 2;
        };
        expect(await middleOf(settings), locale).toBeCloseTo(await middleOf(logo), 0);
      } finally {
        await context.close();
      }
    }
  });

  await test.step('footer of a short page is at the bottom of the window', async () => {
    await page.setViewportSize({ width: 360, height: 1200 });
    await page.goto('/p/zkpay1damaged');
    const { y = 0, height = 0 } = (await page.getByRole('contentinfo').boundingBox()) ?? {};
    expect(y + height).toBeCloseTo(1200, 0);
  });

  await test.step('heading breaks between words, not between an amount and its coin', async () => {
    const received = { confirmed: '20000000', pending: '0' };
    await mockNetworks(page, { registered: paymentAnswer(usdc, { status: 'partial', received }) });
    await page.goto(`${WITH_ZKPAY}/p/${usdc.id}`);
    const heading = page.getByRole('heading', { name: 'Received 20.00 USDC of 25.00 USDC' });
    await expect(heading).toBeVisible();

    for (const width of [320, 360, 375, 390, 412, 430]) {
      await page.setViewportSize({ width, height: 800 });
      const linesOfAmounts = await heading.locator('bdi').evaluateAll((amounts) =>
        amounts.map((amount) => {
          const range = document.createRange();
          range.selectNodeContents(amount);
          return range.getClientRects().length;
        }),
      );
      expect(linesOfAmounts, `${String(width)}px`).toEqual([1, 1]);
    }
  });
});

test.describe('Arabic left-to-right values', () => {
  test.use({ locale: 'ar', viewport: NARROW_PHONE });

  test('addresses and amounts read from the left on checkout, record, and partial-payment heading', async ({ page }) => {
    await mockNetworks(page);

    for (const path of ['/p/', '/x/']) {
      await test.step(path, async () => {
        await page.goto(path + usdc.id);
        const address = shownAddress(page).first();
        await expect(address).toHaveText(usdc.deposit.address);
        const [first = 0, second = 0] = await address
          .locator('> *')
          .evaluateAll((groups) => groups.map((group) => group.getBoundingClientRect().left));
        expect(first).toBeLessThan(second);

        const amount = page.locator('h1 bdi');
        await expect(amount).toHaveText('25.00 USDC');
        expect(await isReadFromTheLeft(amount)).toBe(true);
      });
    }

    await test.step('amounts inside a partial-payment sentence', async () => {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      const received = { confirmed: '20000000', pending: '0' };
      await mockNetworks(page, { registered: paymentAnswer(usdc, { status: 'partial', received }) });
      await page.goto(`${WITH_ZKPAY}/p/${usdc.id}`);
      const amounts = page.locator('h1 bdi');
      await expect(amounts).toContainText(['20.00 USDC', '25.00 USDC']);
      for (const amount of await amounts.all()) expect(await isReadFromTheLeft(amount)).toBe(true);
    });
  });
});
