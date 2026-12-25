import { expect, type Page } from '@playwright/test';
import { SUPPORTED_LOCALES, loadMessages } from '@zkpay/i18n';
import { getSnapshot } from '@zkpay/registry';
import { doubleLetters, findCutOff, test } from '@zkpay/ui/browser-checks';
import { PAYMENTS, SCREENS } from './screens.ts';
import { mockNetworks } from './network.ts';

const NARROW_PHONE = { width: 320, height: 740 };

for (const locale of SUPPORTED_LOCALES) {
  test.describe(`for a reader in "${locale}" with letters twice as large`, () => {
    test.use({ locale, viewport: NARROW_PHONE });

    for (const { name, show } of SCREENS) {
      test(`nothing is cut off on a narrow phone: ${name}`, async ({ page }) => {
        await show(page, await loadMessages(locale));
        await doubleLetters(page);

        expect(await findCutOff(page)).toEqual([]);
      });
    }
  });
}

/** Two Latin words in a row that name nothing are a text that nobody translated. */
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

test.describe('in Arabic', () => {
  test.use({ locale: 'ar', viewport: NARROW_PHONE });

  for (const { name, show } of SCREENS) {
    test(`${name} is read from the right and has no English in it`, async ({ page }) => {
      await show(page, await loadMessages('ar'));

      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
      expect(await findEnglish(page)).toEqual([]);
    });
  }

  for (const path of ['/p/', '/x/']) {
    test(`the address and the amount of ${path} still read from the left`, async ({ page }) => {
      const { usdc } = PAYMENTS;
      await mockNetworks(page);
      await page.goto(path + usdc.id);

      const address = page.locator('[data-slot="address-groups"]').first();
      await expect(address).toHaveText(usdc.deposit.address);
      const [first = 0, second = 0] = await address
        .locator('> *')
        .evaluateAll((groups) => groups.map((group) => group.getBoundingClientRect().left));
      expect(first).toBeLessThan(second);

      const amount = page.locator('h1 bdi');
      await expect(amount).toHaveText('25.00 USDC');
      const [digits = 0, coin = 0] = await amount.evaluate(({ firstChild }) =>
        [0, 6].map((start) => {
          const range = document.createRange();
          if (firstChild === null) return 0;
          range.setStart(firstChild, start);
          range.setEnd(firstChild, start + 4);
          return range.getBoundingClientRect().left;
        }),
      );
      expect(digits).toBeLessThan(coin);
    });
  }
});
