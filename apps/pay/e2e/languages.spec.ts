import { expect, type Locator, type Page } from '@playwright/test';
import { SUPPORTED_LOCALES, loadMessages } from '@zkpay/i18n';
import { getSnapshot } from '@zkpay/registry';
import { doubleLetters, findMisfits, test } from '@zkpay/ui/browser-checks';
import { paymentAnswer } from '../test/payment-answer.ts';
import { mockNetworks } from './network.ts';
import { PAYMENTS, SCREENS, WITH_ZKPAY } from './screens.ts';

const NARROW_PHONE = { width: 320, height: 740 };

for (const locale of SUPPORTED_LOCALES) {
  test.describe(`for a reader in "${locale}" with letters twice as large`, () => {
    test.use({ locale, viewport: NARROW_PHONE });

    for (const { name, show } of SCREENS) {
      test(`nothing is cut off on a narrow phone: ${name}`, async ({ page }) => {
        await show(page, await loadMessages(locale));
        await doubleLetters(page);

        expect(await findMisfits(page)).toEqual([]);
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

/** A long value fills several lines, and each of them has to start on the left, like in a wallet or a terminal. */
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

test.describe('in Arabic', () => {
  test.use({ locale: 'ar', viewport: NARROW_PHONE });

  for (const { name, show } of SCREENS) {
    test(`${name} is read from the right and has no English in it`, async ({ page }) => {
      await show(page, await loadMessages('ar'));

      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
      expect(await findEnglish(page)).toEqual([]);
      expect(await findCrookedValues(page)).toEqual([]);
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
      expect(await isReadFromTheLeft(amount)).toBe(true);
    });
  }

  test('the amounts inside of a sentence still read from the left', async ({ page }) => {
    const { usdc } = PAYMENTS;
    const received = { confirmed: '20000000', pending: '0' };
    await mockNetworks(page, { registered: paymentAnswer(usdc, { status: 'partial', received }) });
    await page.goto(`${WITH_ZKPAY}/p/${usdc.id}`);
    const amounts = page.locator('h1 bdi');
    await expect(amounts).toContainText(['20.00 USDC', '25.00 USDC']);

    for (const amount of await amounts.all()) expect(await isReadFromTheLeft(amount)).toBe(true);
  });
});
