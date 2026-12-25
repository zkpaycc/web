import { expect } from '@playwright/test';
import { englishMessages } from '@zkpay/i18n';
import { expectAccessible, findSmallTargets, test } from '@zkpay/ui/browser-checks';
import { SCREENS } from './screens.ts';

const THEMES = [
  { name: 'light', colorScheme: 'light', contrast: 'no-preference' },
  { name: 'dark', colorScheme: 'dark', contrast: 'no-preference' },
  { name: 'light with more contrast', colorScheme: 'light', contrast: 'more' },
  { name: 'dark with more contrast', colorScheme: 'dark', contrast: 'more' },
] as const;

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

for (const { name, show } of SCREENS) {
  test(`${name} is accessible in every theme, on a phone and on a desktop`, async ({ page }) => {
    await show(page, englishMessages);

    for (const { name: theme, ...media } of THEMES) {
      await page.emulateMedia(media);
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await test.step(`${theme}, ${String(width)}px`, () => expectAccessible(page));
      }
    }
  });

  test(`a finger can hit every control of ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await show(page, englishMessages);

    expect(await findSmallTargets(page)).toEqual([]);
  });
}
