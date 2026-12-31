import process from 'node:process';
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type JSHandle, type Locator, type Page } from '@playwright/test';
import jsQR from 'jsqr';

const FAILED_REQUEST = /^Failed to load resource/;
/** For a screenshot, Playwright adds a style that the policy refuses. Only Safari's engine reports that one. */
const REFUSED_STYLE = /^Refused to apply a stylesheet/;

export const test = base.extend<{ readonly browserReports: undefined }>({
  browserReports: [
    async ({ page, browserName }, use) => {
      const reports: string[] = [];
      page.on('pageerror', ({ message }) => reports.push(message));
      page.on('console', (message) => {
        const text = message.text();
        const isExpected = FAILED_REQUEST.test(text) || (browserName === 'webkit' && REFUSED_STYLE.test(text));
        if (message.type() === 'error' && !isExpected) reports.push(text);
      });
      await use(undefined);
      expect(reports).toEqual([]);
    },
    { auto: true },
  ],
});

const FOCUS_RING = 'solid 2px 2px';

export const THEMES = [
  { name: 'light', colorScheme: 'light', contrast: 'no-preference' },
  { name: 'dark', colorScheme: 'dark', contrast: 'no-preference' },
  { name: 'light with more contrast', colorScheme: 'light', contrast: 'more' },
  { name: 'dark with more contrast', colorScheme: 'dark', contrast: 'more' },
] as const;

const WIDTHS = [320, 375, 430, 640, 768, 1024, 1280, 1920];

/** Base UI makes its focus guards buttons for VoiceOver only, whose cursor they send back into the dialog. */
const FOCUS_GUARDS = '[data-base-ui-focus-guard]';

async function waitForFades(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const isFading = ({ timeline, playState, effect }: Animation): boolean =>
      timeline === document.timeline && playState === 'running' && effect?.getComputedTiming().endTime !== Infinity;
    return document.querySelector('[data-starting-style]') === null && !document.getAnimations().some(isFading);
  });
}

export async function expectAccessible(page: Page, rules?: readonly string[]): Promise<void> {
  await waitForFades(page);
  const builder = new AxeBuilder({ page }).exclude(FOCUS_GUARDS);
  const configured =
    rules === undefined
      ? builder.options({ rules: { 'target-size': { enabled: true } } })
      : builder.withRules([...rules]);
  const { violations } = await configured.analyze();
  const found = violations.flatMap(({ id, nodes }) =>
    nodes.map(({ html, any }) => `${id}: ${html} ${any[0]?.message ?? ''}`),
  );
  expect(found).toEqual([]);
}

export async function expectAccessibleInEveryTheme(page: Page): Promise<void> {
  test.slow();
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [index, { name, ...media }] of THEMES.entries()) {
      await page.emulateMedia(media);
      const rules = index === 0 ? undefined : ['color-contrast', 'link-in-text-block'];
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await test.step(`${name}, ${String(width)}px`, () => expectAccessible(page, rules));
      }
    }
  } finally {
    await page.emulateMedia({ colorScheme: 'light', contrast: 'no-preference', reducedMotion: 'no-preference' });
  }
}

interface LayoutShift extends PerformanceEntry {
  readonly value: number;
  readonly hadRecentInput: boolean;
  readonly sources: readonly { readonly node: Node | null }[];
}

interface MeasuredShift {
  readonly score: number;
  readonly moved: readonly string[];
}

/** Call it before the page opens. Every answer comes late, so that the page is seen without them first. */
export async function measureLayoutShift(page: Page): Promise<() => Promise<MeasuredShift>> {
  await page.addInitScript(() => {
    const { fetch: ask } = globalThis;
    globalThis.fetch = async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return ask(...args);
    };

    const shifts: LayoutShift[] = [];
    Object.assign(globalThis, { shifts });
    new PerformanceObserver((list) => {
      shifts.push(...(list.getEntries() as LayoutShift[]));
    }).observe({ type: 'layout-shift', buffered: true });
  });

  return async (): Promise<MeasuredShift> => {
    await page.waitForLoadState('networkidle');
    return page.evaluate(() => {
      const { shifts } = globalThis as unknown as { readonly shifts: readonly LayoutShift[] };
      const unprompted = shifts.filter(({ hadRecentInput }) => !hadRecentInput);
      return {
        score: unprompted.reduce((sum, { value }) => sum + value, 0),
        moved: unprompted.flatMap(({ sources, startTime }) =>
          sources.map(({ node }) => `after ${startTime.toFixed()} ms: "${(node?.textContent ?? '').trim().slice(0, 60)}"`),
        ),
      };
    });
  };
}

export function findMisfits(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const elements = [...document.querySelectorAll('body *')];
    const nameOf = (element: Element): string =>
      `${element.localName}.${element.getAttribute('data-slot') ?? ''} "${element.textContent.trim().slice(0, 60)}"`;

    const isOutside = (element: Element): boolean => {
      const { left, right, width } = element.getBoundingClientRect();
      return width > 1 && (left < -0.5 || right > root.clientWidth + 0.5);
    };
    const outside = elements.filter((element) => isOutside(element) && ![...element.children].some(isOutside));

    const hidesTheRest = (element: Element): boolean =>
      element.clientWidth > 1 &&
      element.scrollWidth > element.clientWidth &&
      !element.matches('input, textarea') &&
      ['hidden', 'clip'].includes(getComputedStyle(element).overflowX);

    const SHORT_WORD = /(?<!\S)-{0,2}[^\s/-]{2,12}(?!\S)/g;
    const range = document.createRange();
    const isBroken = (text: Node, start: number, end: number): boolean => {
      range.setStart(text, start);
      range.setEnd(text, end);
      return new Set(Array.from(range.getClientRects(), ({ top }) => Math.round(top))).size > 1;
    };
    const brokenWordsIn = (element: Element): readonly string[] =>
      [...element.childNodes]
        .filter(({ nodeType }) => nodeType === Node.TEXT_NODE)
        .flatMap((text) =>
          Array.from((text.textContent ?? '').matchAll(SHORT_WORD))
            .filter(({ 0: word, index }) => isBroken(text, index, index + word.length))
            .map(({ 0: word }) => word),
        );

    return [
      ...(root.scrollWidth > root.clientWidth ? outside.map((element) => `past the edge: ${nameOf(element)}`) : []),
      ...elements.filter(hidesTheRest).map((element) => `cut off in ${nameOf(element)}`),
      ...elements.flatMap((element) =>
        brokenWordsIn(element).map((word) => `"${word}" is broken in two in ${nameOf(element)}`),
      ),
    ];
  });
}

export async function expectSinglePrimaryAction(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog');
  const layer = (await dialog.count()) > 0 ? dialog : page.getByRole('main');
  const mainButtons = await layer.locator('.bg-primary:is(button, a):visible').allTextContents();
  expect(mainButtons.length, mainButtons.join(', ')).toBeLessThanOrEqual(1);
}

export async function expectTablesFitPhone(page: Page): Promise<void> {
  const cutOff = await page
    .locator('[data-slot="table-container"]')
    .evaluateAll((tables) =>
      tables
        .filter((table) => table.scrollWidth > table.clientWidth)
        .map((table) => table.getAttribute('aria-label')),
    );
  expect(cutOff).toEqual([]);
}

export async function expectToFitEveryWidth(
  page: Page,
  options: { readonly tablesFitPhone?: boolean } = {},
): Promise<void> {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    expect(await findMisfits(page), `${String(width)}px`).toEqual([]);
    if (options.tablesFitPhone === true && width === 320) {
      await expectTablesFitPhone(page);
    }
  }
}

export interface CheckScreenOptions {
  readonly singlePrimaryAction?: boolean;
  readonly tablesFitPhone?: boolean;
  readonly doubleLetters?: boolean;
  readonly beforeResize?: (page: Page) => Promise<void>;
}

/** Runs the shared checks on one loaded screen in an order that keeps state clean across steps. */
export async function checkScreen(page: Page, options: CheckScreenOptions = {}): Promise<void> {
  await options.beforeResize?.(page);
  if (options.singlePrimaryAction === true && engineOf(page) === 'chromium') {
    await expectSinglePrimaryAction(page);
  }
  if (engineOf(page) === 'chromium') {
    await expectAccessibleInEveryTheme(page);
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.scrollTo(0, 0);
        requestAnimationFrame(() => {
          resolve();
        });
      }),
  );
  expect(await findKeyboardProblems(page)).toEqual([]);
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest('[role="dialog"], [role="alertdialog"]') === null) {
      active.blur();
    }
    window.scrollTo(0, 0);
  });

  await expectToFitEveryWidth(
    page,
    options.tablesFitPhone === undefined ? {} : { tablesFitPhone: options.tablesFitPhone },
  );

  await page.setViewportSize({ width: 360, height: 740 });
  expect(await findSmallTargets(page)).toEqual([]);

  if (options.doubleLetters === true) {
    await page.setViewportSize({ width: 320, height: 740 });
    await doubleLetters(page);
    expect(await findMisfits(page)).toEqual([]);
  }
}

function findControls(page: Page): Promise<JSHandle<readonly HTMLElement[]>> {
  return page.evaluateHandle(() => {
    const CONTROLS = 'a[href], button, input, select, textarea, summary, [role="radio"], [role="checkbox"], [role="tab"]';
    const canBeUsed = (control: HTMLElement): boolean => {
      const { width, height } = control.getBoundingClientRect();
      return (
        control.checkVisibility({ visibilityProperty: true }) &&
        width + height > 2 &&
        control.closest('[inert], [aria-hidden="true"], [data-slot="skip-link"]') === null &&
        !control.matches(':disabled')
      );
    };
    return [...document.querySelectorAll<HTMLElement>(CONTROLS)].filter(canBeUsed);
  });
}

const namesOf = (controls: JSHandle<readonly HTMLElement[]>): Promise<readonly string[]> =>
  controls.evaluate((found) =>
    found.map((control) => `${control.localName}: ${control.getAttribute('aria-label') ?? control.textContent}`),
  );

export async function findSmallTargets(page: Page): Promise<readonly string[]> {
  const controls = await findControls(page);
  const missed = await controls.evaluate((found) => {
    const REACH = 21;
    const isInSentence = (control: Element): boolean =>
      control.matches('a') &&
      getComputedStyle(control).display === 'inline' &&
      control.parentElement?.textContent.trim() !== control.textContent.trim();
    const answersAt = (control: Element, x: number, y: number): boolean => {
      const hit = document.elementFromPoint(x, y);
      if (hit === null) return false;
      const label = hit.closest('label');
      return control.contains(hit) || (label !== null && (label.contains(control) || label.htmlFor === control.id));
    };
    const canBeMissed = (control: Element): boolean => {
      control.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const { left, top, width, height } = control.getBoundingClientRect();
      const [x, y] = [left + width / 2, top + height / 2];
      const around = [[x, y - REACH], [x, y + REACH], [x - REACH, y], [x + REACH, y]] as const;
      return !around.every(([atX, atY]) => answersAt(control, atX, atY));
    };
    return found.map((control) => !isInSentence(control) && canBeMissed(control));
  });
  return (await namesOf(controls)).filter((_name, index) => missed[index]);
}

export async function findKeyboardProblems(page: Page): Promise<readonly string[]> {
  const controls = await findControls(page);
  const names = await namesOf(controls);
  const problems: string[] = [];
  const reached = new Set<number>();

  let lastIndex = -1;
  for (let presses = 0; presses < 2 * names.length + 12; presses += 1) {
    await pressTab(page);
    const index = await controls.evaluate((found) => found.indexOf(document.activeElement as HTMLElement));
    if (index !== lastIndex && reached.has(index)) break;
    lastIndex = index;
    if (index === -1 || reached.has(index)) continue;
    reached.add(index);

    const isCovered = await controls.evaluate(async (found, at) => {
      const control = found[at] as HTMLElement;
      const middleInWindow = (start: number, end: number, windowSize: number): number =>
        (Math.max(start, 0) + Math.min(end, windowSize)) / 2;
      const isInView = (): boolean => {
        const [firstLine = new DOMRect()] = control.getClientRects();
        const { left, right, top, bottom } = firstLine;
        const x = middleInWindow(left, right, innerWidth);
        const y = middleInWindow(top, bottom, innerHeight);
        return control.contains(document.elementFromPoint(x, y));
      };
      // Safari's engine scrolls to a control with the next frame, which can take a second right after a page has loaded.
      const deadline = performance.now() + 3_000;
      while (!isInView() && performance.now() < deadline) await new Promise(requestAnimationFrame);
      return !isInView();
    }, index);
    const ring = await focusRing(page.locator(':focus'));
    if (isCovered) problems.push(`covered: ${String(names[index])}`);
    if (ring !== FOCUS_RING) problems.push(`with the outline "${ring}": ${String(names[index])}`);
  }

  const passed = await controls.evaluate(
    (found, seen) => {
      const groupOf = (control: HTMLElement | undefined): Element | null =>
        control?.role === 'combobox'
          ? document.getElementById(control.getAttribute('aria-controls') ?? '')
          : (control?.closest('[role="radiogroup"]') ?? null);
      const groups = seen.map((index) => groupOf(found[index]));
      return found.map((control, index) => !seen.includes(index) && !groups.some((group) => group?.contains(control) === true));
    },
    [...reached],
  );
  return [...problems, ...names.filter((_name, index) => passed[index]).map((name) => `passed over: ${name}`)];
}

const engineOf = (page: Page): string | undefined => page.context().browser()?.browserType().name();

/** Safari on a Mac passes over links unless the Option key is held. */
export async function pressTab(page: Page): Promise<void> {
  const isSafariOnMac = engineOf(page) === 'webkit' && process.platform === 'darwin';
  await page.keyboard.press(isSafariOnMac ? 'Alt+Tab' : 'Tab');
}

function focusRing(element: Locator): Promise<string> {
  return element.evaluate((node) => {
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(node);
    return `${outlineStyle} ${outlineWidth} ${outlineOffset}`;
  });
}

export async function doubleLetters(page: Page): Promise<void> {
  if (engineOf(page) === 'chromium') {
    const devtools = await page.context().newCDPSession(page);
    await devtools.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  } else {
    await page.locator('html').evaluate((html) => {
      html.style.fontSize = '32px';
    });
  }
  await expect(page.locator('body')).toHaveCSS('font-size', '32px');
}

export async function scanQrCode(code: Locator): Promise<string | undefined> {
  const photo = await code.screenshot();
  const { pixels, width, height } = await code.page().evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    context?.drawImage(image, 0, 0);
    const pixels = context?.getImageData(0, 0, image.width, image.height).data ?? new Uint8ClampedArray();
    return { pixels, width: image.width, height: image.height };
  }, photo.toString('base64'));
  return jsQR(pixels, width, height)?.data;
}
