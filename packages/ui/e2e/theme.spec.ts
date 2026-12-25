import { expect, test, type Page } from '@playwright/test';
import { contrastRatio } from './contrast.ts';

const SURFACES = ['background', 'card', 'popover', 'muted'];
const TINTS = ['info-subtle', 'success-subtle', 'warning-subtle', 'destructive-subtle'];

/** Text on what it is written on. */
const TEXT_PAIRS: readonly (readonly [text: string, on: readonly string[]])[] = [
  ['foreground', [...SURFACES, ...TINTS, 'mark']],
  ['card-foreground', ['card']],
  ['popover-foreground', ['popover']],
  ['secondary-foreground', ['secondary']],
  ['accent-foreground', ['accent']],
  ['muted-foreground', [...SURFACES, ...TINTS, 'secondary', 'accent']],
  ['primary', [...SURFACES, ...TINTS]],
  ['primary-foreground', ['primary', 'primary-hover']],
  ['destructive-foreground', ['destructive']],
  ['destructive', ['background', 'card', 'popover', 'destructive-subtle']],
  ['warning', ['card', 'warning-subtle']],
  ['success', ['card', 'success-subtle']],
  ['info', ['card', 'info-subtle']],
];

/** Lines that show where a control, the focus or the marked group is. */
const LINE_PAIRS: readonly (readonly [line: string, on: readonly string[]])[] = [
  ['input', SURFACES],
  ['ring', SURFACES],
  ['mark-line', ['card', 'muted', 'mark']],
];

const THEMES = [
  { name: 'light', colorScheme: 'light', contrast: 'no-preference', textRatio: 4.5, lineRatio: 3 },
  { name: 'dark', colorScheme: 'dark', contrast: 'no-preference', textRatio: 4.5, lineRatio: 3 },
  { name: 'light with more contrast', colorScheme: 'light', contrast: 'more', textRatio: 7, lineRatio: 4.5 },
  { name: 'dark with more contrast', colorScheme: 'dark', contrast: 'more', textRatio: 7, lineRatio: 4.5 },
] as const;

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

for (const { name, colorScheme, contrast, textRatio, lineRatio } of THEMES) {
  test.describe(name, () => {
    test.use({ colorScheme, contrast });

    test('every text and every line can be told from what is behind it', async ({ page }) => {
      await page.goto('/');

      const colours = await readColours(page);

      expect([...tooFaint(colours, TEXT_PAIRS, textRatio), ...tooFaint(colours, LINE_PAIRS, lineRatio)]).toEqual([]);
    });
  });

  test(`the display settings give the same colours as the system does: ${name}`, async ({ browser }) => {
    const bySystem = await browser.newPage({ colorScheme, contrast });
    await bySystem.goto('/');
    const opposite = colorScheme === 'dark' ? 'light' : 'dark';
    const bySetting = await browser.newPage({ colorScheme: opposite, contrast: 'no-preference' });
    await bySetting.goto('/');

    await bySetting.locator('html').evaluate(
      (html, settings) => {
        html.dataset['theme'] = settings.colorScheme;
        if (settings.contrast === 'more') html.dataset['contrast'] = 'more';
      },
      { colorScheme, contrast },
    );

    expect(await readColours(bySetting)).toEqual(await readColours(bySystem));
    await bySystem.close();
    await bySetting.close();
  });
}

for (const { page: outer, section } of [
  { page: 'light', section: 'dark' },
  { page: 'dark', section: 'light' },
] as const) {
  test(`a ${section} section on a ${outer} page keeps its own colours`, async ({ browser }) => {
    const reference = await browser.newPage({ colorScheme: section });
    await reference.goto('/');
    const mixed = await browser.newPage({ colorScheme: outer });
    await mixed.goto('/');

    await mixed.locator('main').evaluate((main, theme) => {
      main.dataset['theme'] = theme;
    }, section);

    expect(await readColours(mixed, 'main')).toEqual(await readColours(reference));
    expect(await readColours(mixed)).not.toEqual(await readColours(reference));
    await reference.close();
    await mixed.close();
  });
}
