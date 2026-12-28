import { expect } from '@playwright/test';
import { expectAccessibleInEveryTheme, findSmallTargets } from '@zkpay/ui/browser-checks';
import { test } from './fixtures.ts';
import { SCREENS } from './screens.ts';

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

for (const { name, show } of SCREENS) {
  test(`${name} is accessible in every theme, on a phone and on a desktop`, async ({
    page,
    api,
    extension,
  }) => {
    await show(page, api, extension.wallet);

    await expectAccessibleInEveryTheme(page);
  });

  test(`a finger can hit every control of ${name}`, async ({ page, api, extension }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await show(page, api, extension.wallet);

    expect(await findSmallTargets(page)).toEqual([]);
  });
}
