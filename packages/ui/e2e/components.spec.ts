import { expect, type Page } from '@playwright/test';
import { pressTab, test } from './checks.ts';

/** Stands in for the clipboard, which no browser lets a test read back without a prompt. */
async function watchClipboard(page: Page, { refuses = false, holds = '' } = {}): Promise<() => Promise<string[]>> {
  await page.addInitScript(
    ({ isRefused, text }) => {
      const calls: string[] = [];
      Object.assign(window, { clipboardCalls: calls });
      const answer = <T,>(value: T): Promise<T> =>
        isRefused ? Promise.reject(new DOMException('Denied', 'NotAllowedError')) : Promise.resolve(value);
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: (written: string) => {
            calls.push(`write:${written}`);
            return answer(undefined);
          },
          readText: () => {
            calls.push('read');
            return answer(text);
          },
        },
      });
    },
    { isRefused: refuses, text: holds },
  );
  return () => page.evaluate(() => (window as unknown as { clipboardCalls: string[] }).clipboardCalls);
}

const events = (page: Page) => page.getByRole('status').first();

test.describe('Button', () => {
  test('sends a form only when it is the submit button', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: 'Leave it' }).click();
    await expect(events(page)).toHaveText('Nothing yet');

    await page.getByRole('button', { name: 'Send the form' }).click();
    await expect(events(page)).toHaveText('Form sent');
  });

  test('keeps its label and the focus while it is busy', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: 'Save settings' }).click();

    const busy = page.getByRole('button', { name: 'Save settings...' });
    await expect(busy).toHaveAttribute('aria-busy', 'true');
    await expect(busy).toHaveAttribute('aria-disabled', 'true');
    await expect(busy).toBeFocused();
  });
});

test.describe('Dialog', () => {
  test('keeps the focus inside, closes on Escape and gives the focus back', async ({ page }) => {
    await page.goto('/');
    const opener = page.getByRole('button', { name: 'Open the dialog' });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Payment details' });

    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    for (let presses = 0; presses < 6; presses += 1) {
      await pressTab(page);
      await expect(dialog.locator(':focus')).toHaveCount(1);
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('keeps its close button in view while the text scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 500 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Open the dialog' }).click();
    const dialog = page.getByRole('dialog', { name: 'Payment details' });

    await dialog.getByText('number 12.').scrollIntoViewIfNeeded();

    await expect(dialog.getByText('number 12.')).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
  });

  test('says inside what happens inside, because the page behind it is silent', async ({ page }) => {
    await watchClipboard(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Open the dialog' }).click();
    const dialog = page.getByRole('dialog', { name: 'Payment details' });

    await dialog.getByRole('button', { name: 'Copy ref' }).click();

    await expect(dialog.getByRole('status')).toHaveText('Copied: Copy ref');
  });

  test('a confirm dialog starts on the safe choice', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: 'Open the confirm dialog' }).click();

    const dialog = page.getByRole('alertdialog', { name: 'Revoke this key?' });
    await expect(dialog).toHaveAccessibleDescription('Software that uses it stops working at once.');
    await expect(dialog.getByRole('button', { name: 'Keep it' })).toBeFocused();
  });
});

test.describe('CopyButton', () => {
  test('writes exactly the value, says so, and leaves the focus alone', async ({ page }) => {
    const clipboardCalls = await watchClipboard(page);
    await page.goto('/');
    const button = page.getByRole('button', { name: 'Copy amount' }).first();
    const width = (await button.boundingBox())?.width;

    await button.click();

    const copied = page.getByRole('button', { name: 'Copied', exact: true });
    await expect(copied).toBeFocused();
    expect((await copied.boundingBox())?.width).toBe(width);
    expect(await clipboardCalls()).toEqual(['write: 25.00 USDC ']);
    await expect(page.getByRole('status').last()).toHaveText('Copied: Copy amount');
    await expect(button).toHaveAccessibleName('Copy amount', { timeout: 4000 });
  });

  test('offers the value ready to copy by hand when the browser refuses', async ({ page }) => {
    await watchClipboard(page, { refuses: true });
    await page.goto('/');

    await page.getByRole('button', { name: 'Copy Base address' }).click();

    const field = page.getByRole('textbox', { name: 'Copy Base address' });
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('0x9F3a6c1e5B7D2048aAc41b2E6f0D9b83C75e1A24');
    expect(await field.evaluate((element: HTMLTextAreaElement) => element.selectionEnd - element.selectionStart)).toBe(42);
  });
});

test.describe('PasteButton', () => {
  test('reads the clipboard only when it is pressed', async ({ page }) => {
    const clipboardCalls = await watchClipboard(page, { holds: 'zkpay1qx7f' });
    await page.goto('/');
    const field = page.getByRole('textbox', { name: 'Payment ids' });
    await field.focus();
    expect(await clipboardCalls()).toEqual([]);

    await page.getByRole('button', { name: 'Paste' }).click();

    await expect(field).toHaveValue('zkpay1qx7f');
    expect(await clipboardCalls()).toEqual(['read']);
  });

  test('explains how to paste by hand when the browser refuses', async ({ page }) => {
    await watchClipboard(page, { refuses: true });
    await page.goto('/');

    await page.getByRole('button', { name: 'Paste' }).click();

    await expect(page.getByText('Press Ctrl+V').first()).toBeVisible();
  });
});

test.describe('ChoiceField', () => {
  test('has a name, names its choices and answers the arrow keys', async ({ page }) => {
    await page.goto('/');
    const group = page.getByRole('radiogroup', { name: 'Kind of link' });
    const once = group.getByRole('radio', { name: 'One payment' });
    const reusable = group.getByRole('radio', { name: 'Reusable' });
    await expect(once).toBeChecked();

    await once.press('ArrowDown');
    await expect(reusable).toBeChecked();
    await expect(reusable).toBeFocused();

    await group.getByText('For an order or an invoice.').click();
    await expect(once).toBeChecked();
  });
});

test.describe('TextField', () => {
  test('ties its hint and its error to the field', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('textbox', { name: 'Business or display name' })).toHaveAccessibleDescription(
      'Shown only to your team.',
    );
    const amount = page.getByRole('textbox', { name: 'Amount' });
    await expect(amount).toHaveAccessibleDescription('Use digits and one decimal point.');
    await expect(amount).toHaveAttribute('aria-invalid', 'true');

    await amount.fill('12.50');
    await expect(amount).not.toHaveAttribute('aria-invalid');
    await expect(amount).toHaveAccessibleDescription('');
  });

  test('keeps the coin after the number on a page that is read from the right', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Display settings' }).click();
    await page.getByRole('radio', { name: 'العربية' }).click();
    await page.keyboard.press('Escape');

    const amount = await page.getByRole('textbox', { name: 'Amount' }).boundingBox();
    const coin = await page.getByText('USDC', { exact: true }).first().boundingBox();

    expect(coin?.x).toBeGreaterThan((amount?.x ?? 0) + (amount?.width ?? 0) / 2);
  });
});

test.describe('Disclosure', () => {
  test('turns its arrow when it opens, and not that of another one inside it', async ({ page }) => {
    await page.goto('/');
    const outer = page.locator('summary', { hasText: 'Wallet showed a warning?' });
    const inner = page.locator('summary', { hasText: 'What this warning says' });

    await outer.click();
    await expect(outer.locator('svg')).toHaveCSS('rotate', '180deg');
    await expect(inner.locator('svg')).toHaveCSS('rotate', 'none');

    await inner.click();
    await expect(inner.locator('svg')).toHaveCSS('rotate', '180deg');
  });
});

test.describe('CheckboxField', () => {
  test('is ticked through its label and described by its hint', async ({ page }) => {
    await page.goto('/');
    const box = page.getByRole('checkbox', { name: 'Test networks only' });
    await expect(box).toBeChecked();
    await expect(box).toHaveAccessibleDescription('Nothing here moves real money.');

    await page.getByText('Test networks only').click();
    await expect(box).not.toBeChecked();
  });
});

test.describe('Link', () => {
  test('opens a page of this app without loading it again', async ({ page }) => {
    await page.goto('/');
    let loads = 0;
    page.on('framenavigated', () => { loads += 1; });

    await page.getByRole('link', { name: 'a link in this app' }).click();

    await expect(events(page)).toHaveText('Opened /here');
    expect(loads).toBe(0);
  });

  test('leaves a press with a modifier key to the browser', async ({ page }) => {
    await page.goto('/');
    const handled = await page.getByRole('link', { name: 'a link in this app' }).evaluate((link) => {
      const stopAfterReact = (event: Event): void => { event.preventDefault(); };
      const press = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true });
      let wasPreventedByLink = true;
      document.addEventListener('click', (event) => {
        wasPreventedByLink = event.defaultPrevented;
        stopAfterReact(event);
      }, { once: true });
      link.dispatchEvent(press);
      return wasPreventedByLink;
    });

    expect(handled).toBe(false);
    await expect(events(page)).toHaveText('Nothing yet');
  });

  test('opens another site in a new tab, says so and keeps the page to itself', async ({ page }) => {
    await page.goto('/');

    const link = page.getByRole('link', { name: 'a link to another site (opens in a new tab)' });

    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

test('StopScreen interrupts the screen reader and puts it at the heading', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Show the stop screen' }).click();

  const stop = page.getByRole('alert').filter({ hasText: "Don't pay" });
  await expect(stop.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(stop).toContainText("This link doesn't use the zkpay contract.");
});

test('SkipLink moves the focus to the content and leaves the address of the page alone', async ({ page }) => {
  await page.goto('/#screen');

  await pressTab(page);
  const link = page.getByRole('link', { name: 'Skip to main content' });
  await expect(link).toBeInViewport();
  await page.keyboard.press('Enter');

  await expect(page.locator('main')).toBeFocused();
  expect(new URL(page.url()).hash).toBe('#screen');
});

test.describe('DisplaySettings', () => {
  test('change the page at once and are still there after a reload', async ({ page }) => {
    await page.goto('/');
    const fontSize = (): Promise<number> =>
      page.locator('h1').evaluate((heading) => Number.parseFloat(getComputedStyle(heading).fontSize));
    const before = await fontSize();

    await page.getByRole('button', { name: 'Display settings' }).click();
    await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Dark' }).click();
    await page.getByRole('radiogroup', { name: 'Text size' }).getByRole('radio', { name: '150%' }).click();
    await page.getByRole('checkbox', { name: 'High contrast' }).click();
    const look = (): Promise<string> => page.locator('body').evaluate((body) => getComputedStyle(body).backgroundColor);

    expect(await look()).toBe('rgb(0, 0, 0)');
    expect(await fontSize()).toBe(before * 1.5);
    await page.reload();
    expect(await look()).toBe('rgb(0, 0, 0)');
    expect(await fontSize()).toBe(before * 1.5);
  });

  test('turn the page round for a language that is read from the right', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Display settings' }).click();
    await page.getByRole('radio', { name: 'العربية' }).click();

    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const light = page.getByRole('radio', { name: 'فاتح' });
    await page.getByRole('radio', { name: 'النظام' }).press('ArrowLeft');
    await expect(light).toBeChecked();
  });
});
