import { expect, type Page } from '@playwright/test';
import { test, THEMES } from './checks.ts';
import { contrastRatio } from './contrast.ts';

const SURFACES = ['background', 'card', 'popover', 'muted'];
const TINTS = ['info-subtle', 'success-subtle', 'warning-subtle', 'destructive-subtle'];

const TEXT_PAIRS: readonly (readonly [text: string, on: readonly string[]])[] = [
  ['foreground', [...SURFACES, ...TINTS, 'secondary', 'accent', 'mark']],
  ['muted-foreground', [...SURFACES, ...TINTS, 'secondary', 'accent']],
  ['primary', [...SURFACES, ...TINTS]],
  ['primary-foreground', ['primary', 'primary-hover']],
  ['destructive-foreground', ['destructive']],
  ['destructive', ['background', 'card', 'popover', 'destructive-subtle']],
  ['warning', ['card', 'warning-subtle']],
  ['success', ['card', 'success-subtle']],
  ['info', ['card', 'info-subtle']],
];

const LINE_PAIRS: readonly (readonly [line: string, on: readonly string[]])[] = [
  ['input', SURFACES],
  ['ring', SURFACES],
  ['mark-line', ['card', 'muted', 'mark']],
];

const NAMES = [...new Set([...TEXT_PAIRS, ...LINE_PAIRS].flatMap(([colour, on]) => [colour, ...on]))];

function readColours(page: Page, selector = 'html'): Promise<Record<string, string>> {
  return page.locator(selector).evaluate((element, names) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--${name}`).trim()]));
  }, NAMES);
}

function tooFaint(
  colours: Readonly<Record<string, string>>,
  pairs: typeof TEXT_PAIRS,
  ratio: number,
): readonly string[] {
  return pairs.flatMap(([colour, surfaces]) =>
    surfaces
      .map((on) => ({ on, measured: contrastRatio(colours[colour] ?? '', colours[on] ?? '') }))
      .filter(({ measured }) => !(measured >= ratio))
      .map(({ on, measured }) => `${colour} on ${on} is ${measured.toFixed(2)}, needs ${String(ratio)}`),
  );
}

test('every theme meets contrast ratios and display settings match system media', async ({ page }) => {
  await page.goto('/');

  for (const { name, colorScheme, contrast } of THEMES) {
    await test.step(name, async () => {
      await page.locator('html').evaluate((html) => {
        delete html.dataset['theme'];
        delete html.dataset['contrast'];
      });
      await page.emulateMedia({ colorScheme, contrast });
      const bySystem = await readColours(page);

      const [textRatio, lineRatio] = contrast === 'more' ? [7, 4.5] : [4.5, 3];
      expect([...tooFaint(bySystem, TEXT_PAIRS, textRatio), ...tooFaint(bySystem, LINE_PAIRS, lineRatio)]).toEqual([]);

      await page.emulateMedia({ colorScheme: colorScheme === 'dark' ? 'light' : 'dark', contrast: 'no-preference' });
      await page.locator('html').evaluate(
        (html, settings) => {
          html.dataset['theme'] = settings.colorScheme;
          if (settings.contrast === 'more') html.dataset['contrast'] = 'more';
        },
        { colorScheme, contrast },
      );

      expect(await readColours(page)).toEqual(bySystem);
    });
  }
});

test('nested light and dark sections keep their own colours', async ({ page }) => {
  await page.goto('/');

  for (const [outer, inner] of [
    ['light', 'dark'],
    ['dark', 'light'],
  ] as const) {
    await test.step(`${inner} on ${outer}`, async () => {
      await page.locator('main').evaluate((main) => {
        delete main.dataset['theme'];
      });
      await page.emulateMedia({ colorScheme: inner });
      const alone = await readColours(page);

      await page.emulateMedia({ colorScheme: outer });
      await page.locator('main').evaluate((main, theme) => {
        main.dataset['theme'] = theme;
      }, inner);

      expect(await readColours(page, 'main')).toEqual(alone);
      expect(await readColours(page)).not.toEqual(alone);
    });
  }
});
