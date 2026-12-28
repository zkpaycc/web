import { expect } from '@playwright/test';
import { findKeyboardProblems } from '@zkpay/ui/browser-checks';
import { test } from './fixtures.ts';
import { SCREENS } from './screens.ts';

for (const { name, show } of SCREENS) {
  test(`the Tab key reaches every control of ${name}, and shows where it is`, async ({
    page,
    api,
    extension,
  }) => {
    await show(page, api, extension.wallet);

    expect(await findKeyboardProblems(page)).toEqual([]);
  });
}
