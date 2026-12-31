import { expect, type Page } from '@playwright/test';
import { pressTab, test } from './checks.ts';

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

test('Button, ChoiceField, TextField, CheckboxField and Disclosure behave as expected', async ({ page }) => {
  await page.goto('/');

  await test.step('Button submits only when submit type and preserves focus while busy', async () => {
    await page.getByRole('button', { name: 'Leave it' }).click();
    await expect(events(page)).toHaveText('Nothing yet');
    await page.getByRole('button', { name: 'Send the form' }).click();
    await expect(events(page)).toHaveText('Form sent');

    await page.getByRole('button', { name: 'Save settings' }).click();
    const busy = page.getByRole('button', { name: 'Save settings...' });
    await expect(busy).toHaveAttribute('aria-busy', 'true');
    await expect(busy).toHaveAttribute('aria-disabled', 'true');
    await expect(busy).toBeFocused();
  });

  await test.step('ChoiceField responds to arrow keys and descriptions', async () => {
    const group = page.getByRole('radiogroup', { name: 'Kind of link' });
    const once = group.getByRole('radio', { name: 'One-time' });
    const perCustomer = group.getByRole('radio', { name: 'Per customer' });
    await expect(once).toBeChecked();

    await once.press('ArrowDown');
    await expect(perCustomer).toBeChecked();
    await expect(perCustomer).toBeFocused();

    await group.getByText('For an order or an invoice.').click();
    await expect(once).toBeChecked();
  });

  await test.step('CheckboxField toggles via label and links its hint', async () => {
    const box = page.getByRole('checkbox', { name: 'Test networks only' });
    await expect(box).toBeChecked();
    await expect(box).toHaveAccessibleDescription('Nothing here moves real money.');
    await page.getByText('Test networks only').click();
    await expect(box).not.toBeChecked();
  });

  await test.step('Disclosure rotates only its own arrow', async () => {
    const outer = page.locator('summary', { hasText: 'Wallet showed a warning?' });
    const inner = page.locator('summary', { hasText: 'What this warning says' });

    await outer.click();
    await expect(outer.locator('svg')).toHaveCSS('rotate', '180deg');
    await expect(inner.locator('svg')).toHaveCSS('rotate', 'none');

    await inner.click();
    await expect(inner.locator('svg')).toHaveCSS('rotate', '180deg');
  });

  await test.step('TextField ties hint and error and keeps coin after amount in RTL', async () => {
    await expect(page.getByRole('textbox', { name: 'Business or display name' })).toHaveAccessibleDescription(
      'Shown only to your team.',
    );
    const amount = page.getByRole('textbox', { name: 'Amount' });
    await expect(amount).toHaveAccessibleDescription('Use digits and one decimal point.');
    await expect(amount).toHaveAttribute('aria-invalid', 'true');

    await amount.fill('12.50');
    await expect(amount).not.toHaveAttribute('aria-invalid');
    await expect(amount).toHaveAccessibleDescription('');

    await page.getByRole('button', { name: 'Display settings' }).click();
    await page.getByRole('radio', { name: 'العربية' }).click();
    await page.keyboard.press('Escape');

    const amountBox = await amount.boundingBox();
    const coinBox = await page.getByText('USDC', { exact: true }).first().boundingBox();
    expect(coinBox?.x).toBeGreaterThan((amountBox?.x ?? 0) + (amountBox?.width ?? 0) / 2);
  });
});

test('Dialog and confirm dialog trap focus, scroll safely and announce inside', async ({ page }) => {
  await watchClipboard(page);
  await page.goto('/');

  await test.step('Dialog traps focus, announces inside, keeps Close visible while scrolling, and restores focus', async () => {
    const opener = page.getByRole('button', { name: 'Open the dialog' });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Payment details' });

    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    for (let presses = 0; presses < 6; presses += 1) {
      await pressTab(page);
      await expect(dialog.locator(':focus')).toHaveCount(1);
    }

    await dialog.getByRole('button', { name: 'Copy ref' }).click();
    await expect(dialog.getByRole('status')).toHaveText('Copied: Copy ref');

    await page.setViewportSize({ width: 360, height: 500 });
    await dialog.getByText('number 12.').scrollIntoViewIfNeeded();
    await expect(dialog.getByText('number 12.')).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  await test.step('confirm dialog starts on the safe choice', async () => {
    await page.getByRole('button', { name: 'Open the confirm dialog' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Revoke this key?' });
    await expect(dialog).toHaveAccessibleDescription('Software that uses it stops working at once.');
    await expect(dialog.getByRole('button', { name: 'Keep it' })).toBeFocused();
  });
});

test('CopyButton and PasteButton work with clipboard access', async ({ page }) => {
  const clipboardCalls = await watchClipboard(page, { holds: 'zkpay1qx7f' });
  await page.goto('/');

  const field = page.getByRole('textbox', { name: 'Payment ids' });
  await field.focus();
  expect(await clipboardCalls()).toEqual([]);

  await page.getByRole('button', { name: 'Paste' }).click();
  await expect(field).toHaveValue('zkpay1qx7f');
  expect(await clipboardCalls()).toEqual(['read']);

  const button = page.getByRole('button', { name: 'Copy amount' });
  const width = (await button.boundingBox())?.width;
  await button.click();

  const copied = page.getByRole('button', { name: 'Copied', exact: true });
  await expect(copied).toBeFocused();
  expect((await copied.boundingBox())?.width).toBe(width);
  expect(await clipboardCalls()).toEqual(['read', 'write: 25.00 USDC ']);
  await expect(page.getByRole('status').last()).toHaveText('Copied: Copy amount');
  await expect(button).toBeVisible();
});

test('CopyButton and PasteButton offer manual fallback when clipboard is refused', async ({ page }) => {
  await watchClipboard(page, { refuses: true });
  await page.goto('/');

  await page.getByRole('button', { name: 'Copy Base address' }).click();
  const field = page.getByRole('textbox', { name: 'Copy Base address' });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('0x9F3a6c1e5B7D2048aAc41b2E6f0D9b83C75e1A24');
  expect(await field.evaluate((element: HTMLTextAreaElement) => element.selectionEnd - element.selectionStart)).toBe(42);

  await page.getByRole('button', { name: 'Paste' }).click();
  await expect(page.getByText('Press Ctrl+V').first()).toBeVisible();
});

test('SkipLink, Link and StopScreen handle navigation and focus', async ({ page }) => {
  await page.goto('/#screen');

  await test.step('SkipLink moves focus to main and preserves hash', async () => {
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeAttached();
    await pressTab(page);
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    expect(new URL(page.url()).hash).toBe('#screen');
  });

  await test.step('Link handles external attrs, modifier clicks and in-app navigation', async () => {
    const external = page.getByRole('link', { name: 'a link to another site (opens in a new tab)' });
    await expect(external).toHaveAttribute('target', '_blank');
    await expect(external).toHaveAttribute('rel', 'noopener noreferrer');

    const internal = page.getByRole('link', { name: 'a link in this app' });
    const isTaken = await internal.evaluate((link) => {
      let isPrevented = true;
      document.addEventListener(
        'click',
        (event) => {
          isPrevented = event.defaultPrevented;
          event.preventDefault();
        },
        { once: true },
      );
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true }));
      return isPrevented;
    });
    expect(isTaken).toBe(false);
    await expect(events(page)).toHaveText('Nothing yet');

    let loads = 0;
    page.on('framenavigated', () => {
      loads += 1;
    });
    await internal.click();
    await expect(events(page)).toHaveText('Opened /here');
    expect(loads).toBe(0);
  });

  await test.step('StopScreen interrupts screen reader and focuses heading', async () => {
    await page.getByRole('button', { name: 'Show the stop screen' }).click();
    const stop = page.getByRole('alert').filter({ hasText: "Don't pay" });
    await expect(stop.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(stop).toContainText("This link doesn't use the zkpay contract.");
  });
});

test('DisplaySettings persist across reload and flip for RTL arrow navigation', async ({ page }) => {
  await page.goto('/');
  const fontSize = (): Promise<number> =>
    page.locator('h1').evaluate((heading) => Number.parseFloat(getComputedStyle(heading).fontSize));
  const look = (): Promise<string> => page.locator('body').evaluate((body) => getComputedStyle(body).backgroundColor);
  const before = await fontSize();

  await page.getByRole('button', { name: 'Display settings' }).click();
  await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Dark' }).click();
  await page.getByRole('radiogroup', { name: 'Text size' }).getByRole('radio', { name: '150%' }).click();
  await page.getByRole('checkbox', { name: 'High contrast' }).click();

  expect(await look()).toBe('rgb(0, 0, 0)');
  expect(await fontSize()).toBe(before * 1.5);
  await page.reload();
  expect(await look()).toBe('rgb(0, 0, 0)');
  expect(await fontSize()).toBe(before * 1.5);

  await page.getByRole('button', { name: 'Display settings' }).click();
  await page.getByRole('radio', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const light = page.getByRole('radio', { name: 'فاتح' });
  await page.getByRole('radio', { name: 'النظام' }).press('ArrowLeft');
  await expect(light).toBeChecked();
});
