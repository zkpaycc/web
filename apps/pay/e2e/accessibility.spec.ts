import { expect } from '@playwright/test';
import { englishMessages } from '@zkpay/i18n';
import { expectAccessibleInEveryTheme, findSmallTargets, test } from '@zkpay/ui/browser-checks';
import { SCREENS } from './screens.ts';

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

for (const { name, show } of SCREENS) {
  test(`${name} is accessible in every theme, on a phone and on a desktop`, async ({ page }) => {
    await show(page, englishMessages);

    await expectAccessibleInEveryTheme(page);
  });

  test(`a finger can hit every control of ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await show(page, englishMessages);

    expect(await findSmallTargets(page)).toEqual([]);
  });
}
