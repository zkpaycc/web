import { expect, test, type Locator, type Page } from '@playwright/test';
import { assertAccessible, getE2eGoldenIds, installLocalFirstNetwork, pixelsCutOff } from './fixtures.ts';

function focusRing(element: Locator): Promise<string> {
  return element.evaluate((node) => {
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(node);
    return `${outlineStyle} ${outlineWidth} ${outlineOffset}`;
  });
}

test('the keyboard shows the same ring on a text field as on the button after it', async ({ page }) => {
  await page.goto('/x');
  const field = page.getByRole('textbox', { name: 'Payment id, checkout link, address or transaction hash' });
  await field.focus();
  const ringOnField = await focusRing(field);
  await page.keyboard.press('Tab');
  const button = page.getByRole('button', { name: 'Paste' });
  await expect(button).toBeFocused();

  expect([ringOnField, await focusRing(button)]).toEqual(['solid 2px 2px', 'solid 2px 2px']);
});

test('a payer sees every digit of a long amount on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const { evmBaseEth } = await getE2eGoldenIds();
  await installLocalFirstNetwork(page, { evmDepositAddress: evmBaseEth.deposit.address });
  await page.goto(`/p/${evmBaseEth.id}`);
  await expect(page.getByText('0.008123456789012345').first()).toBeVisible();

  expect(await pixelsCutOff(page)).toBe(0);
});

test('the terms, privacy and support links are large enough to tap, at the bottom of a short page', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 1200 });
  await page.goto('/new');
  const footer = page.getByRole('contentinfo');
  const box = await footer.boundingBox();
  const heights = await footer
    .getByRole('link')
    .evaluateAll((links) => links.map((link) => link.getBoundingClientRect().height));

  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeCloseTo(1200, 0);
  expect(heights).toHaveLength(3);
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
});

test.describe('skipping to the content', () => {
  const openPayment = async (page: Page, path: string): Promise<void> => {
    const { evmBaseUsdc } = await getE2eGoldenIds();
    await installLocalFirstNetwork(page, { evmDepositAddress: evmBaseUsdc.deposit.address });
    await page.goto(path.replace('<id>', evmBaseUsdc.id));
  };

  for (const { path, shows } of [
    { path: '/#/p/<id>', shows: 'Send 25.00 USDC' },
    { path: '/x/<id>#area=forward', shows: 'Merchant & Recovery Forward Tool' },
  ]) {
    test(`of ${path} keeps the screen, and the next Tab reaches the content`, async ({ page }) => {
      await openPayment(page, path);
      await expect(page.getByText(shows)).toBeVisible();
      const address = page.url();
      await page.locator('.zk-skip-link').press('Enter');
      await page.keyboard.press('Tab');

      await expect(page.locator('main :focus')).toHaveCount(1);
      await expect(page.getByText(shows)).toBeVisible();
      expect(page.url()).toBe(address);
    });
  }

  test('shows it from its top in a small window, without a ring around it', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 180 });
    await openPayment(page, '/x/<id>#area=forward');
    await expect(page.getByText('Merchant & Recovery Forward Tool')).toBeVisible();
    await page.locator('.zk-skip-link').press('Enter');

    const main = page.locator('main');
    expect((await main.boundingBox())?.y).toBeCloseTo(0, 0);
    await expect(main).toHaveCSS('outline-style', 'none');
  });

  test('lets Tab go on from where the reader clicks later', async ({ page }) => {
    const focused = page.locator('main :focus');
    await openPayment(page, '/p/<id>');
    await expect(page.getByText('Send 25.00 USDC')).toBeVisible();
    await page.locator('.zk-skip-link').press('Enter');
    await page.keyboard.press('Tab');
    const firstControl = await focused.textContent();
    await page.locator('main p').last().click();
    await page.keyboard.press('Tab');

    await expect(focused).not.toHaveText(firstControl ?? '');
  });
});

const PHONE_SCREENS = [
  { path: '/p/<id>', payment: 'evmBaseUsdc', loaded: /^Pay .+ USDC on Base$/ },
  { path: '/p/<id>', payment: 'evmBaseEth', loaded: /^Pay .+ ETH on Base$/ },
  { path: '/x', payment: 'evmBaseUsdc', loaded: 'zkpay Explorer' },
  { path: '/x/<id>', payment: 'evmBaseUsdc', loaded: /^Source: https:/ },
  { path: '/x/<id>', payment: 'suiUsdc', loaded: /^Source: https:/ },
  { path: '/create', payment: 'evmBaseUsdc', loaded: 'Create a payment link' },
] as const;

for (const locale of ['en', 'ar']) {
  test.describe(`for a reader in "${locale}" who set letters twice as large in the browser`, () => {
    test.use({ locale, viewport: { width: 320, height: 740 } });

    test.beforeEach(async ({ page }) => {
      const devtools = await page.context().newCDPSession(page);
      await devtools.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
    });

    for (const { path, payment, loaded } of PHONE_SCREENS) {
      test(`${path} with ${payment} uses them and shows everything on a phone`, async ({ page }) => {
        const { id, deposit } = (await getE2eGoldenIds())[payment];
        await installLocalFirstNetwork(page, { evmDepositAddress: deposit.address });
        await page.goto(path.replace('<id>', id));
        await expect(page.getByText(loaded)).toBeVisible();

        await expect(page.locator('body')).toHaveCSS('font-size', '32px');
        expect(await pixelsCutOff(page)).toBe(0);
      });
    }

    test('the warning not to pay shows everything on a phone', async ({ page }) => {
      const { evmBaseUsdc } = await getE2eGoldenIds();
      await installLocalFirstNetwork(page, {
        evmDepositAddress: evmBaseUsdc.deposit.address,
        mode: 'evm-factory-mismatch',
      });
      await page.goto(`/p/${evmBaseUsdc.id}`);
      await expect(page.locator('.zk-stop')).toBeVisible();

      expect(await pixelsCutOff(page)).toBe(0);
    });

    test('the link that skips to the content is out of sight until the keyboard reaches it', async ({ page }) => {
      await page.goto('/x');
      const skipLink = page.locator('.zk-skip-link');
      await expect(skipLink).not.toBeInViewport();
      await page.keyboard.press('Tab');

      await expect(skipLink).toBeInViewport();
    });
  });
}

test.describe('TEST-07 & PAY-08: WCAG 2.2 AA axe-core accessibility across primary routes in light and dark themes', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`has zero axe violations in ${theme} theme across /p/<id>, /x/<id>, /create, and an old order link`, async ({
      page,
    }) => {
      const ids = await getE2eGoldenIds();
      await installLocalFirstNetwork(page, {
        evmDepositAddress: ids.evmBaseUsdc.deposit.address,
      });

      const applyTheme = async (): Promise<void> => {
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
        }, theme);
      };

      // 1. /p/<id> checkout screen
      await page.goto(`/p/${ids.evmBaseUsdc.id}`);
      await expect(page.getByText('Contract verified')).toBeVisible();
      await applyTheme();
      await assertAccessible(page, `/p/<id> (${theme})`);

      // Open PaymentDetailsDrawer and check accessibility
      await page.getByRole('button', { name: 'Payment details' }).first().click();
      await expect(page.getByText('Final destination - do not send directly here.')).toBeVisible();
      await assertAccessible(page, `/p/<id> PaymentDetailsDrawer (${theme})`);
      await page.getByRole('button', { name: 'Close' }).click();

      // Open ProblemSolverDialog and check accessibility
      await page.getByRole('button', { name: 'Problem?' }).click();
      await expect(page.getByRole('heading', { name: 'Problem with your payment?' })).toBeVisible();
      await assertAccessible(page, `/p/<id> ProblemSolverDialog (${theme})`);
      await page.getByRole('button', { name: 'Close' }).click();

      // 2. /x/<id> explorer record & /x/<id>#area=forward
      await page.goto(`/x/${ids.evmBaseUsdc.id}`);
      await expect(page.getByRole('heading', { name: 'Payment Record' })).toBeVisible();
      await applyTheme();
      await assertAccessible(page, `/x/<id> (${theme})`);

      await page.goto(`/x/${ids.evmBaseUsdc.id}#area=forward`);
      await expect(page.getByText('Merchant & Recovery Forward Tool')).toBeVisible();
      await applyTheme();
      await assertAccessible(page, `/x/<id>#area=forward (${theme})`);

      // 3. /create (Create Payment Link)
      await page.goto('/create');
      await expect(page.getByRole('heading', { name: /Create a payment link/ })).toBeVisible();
      await applyTheme();
      await assertAccessible(page, `/create (${theme})`);

      // 4. /o/<handle> (order links are no longer supported)
      await page.goto('/o/01H9X3Y5Z7K2');
      await expect(
        page.getByRole('heading', { name: 'Order links are no longer supported' }),
      ).toBeVisible();
      await applyTheme();
      await assertAccessible(page, `/o/<handle> (${theme})`);
    });
  }
});
