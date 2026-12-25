import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** Base UI makes its focus guards buttons for VoiceOver only, whose cursor they send back into the dialog. */
const FOCUS_GUARDS = '[data-base-ui-focus-guard]';

/** Every axe rule, and the size of targets, which axe leaves out unless it is asked. */
export async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .exclude(FOCUS_GUARDS)
    .options({ rules: { 'target-size': { enabled: true } } })
    .analyze();
  const found = violations.flatMap(({ id, nodes }) =>
    nodes.map(({ html, any }) => `${id}: ${html} ${any[0]?.message ?? ''}`),
  );
  expect(found).toEqual([]);
}

/** Names what reaches past the edge of the page, or past the edge of a box that hides the rest. */
export function findCutOff(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const isOneScreenReaderText = (element: Element): boolean => element.clientWidth <= 1;
    const hidesTheRest = (element: Element): boolean =>
      ['hidden', 'clip'].includes(getComputedStyle(element).overflowX) && !isOneScreenReaderText(element);
    const boxes = [...document.querySelectorAll('body *')].filter(hidesTheRest);
    return [document.documentElement, ...boxes]
      .filter((box) => box.scrollWidth > box.clientWidth)
      .map((box) => `${box.outerHTML.slice(0, 120)} by ${String(box.scrollWidth - box.clientWidth)}px`);
  });
}

/**
 * Names the controls that a finger can miss: those that don't answer 21px above, below, before and after their
 * middle. A link inside a sentence is as large as its line, which WCAG 2.5.8 allows.
 */
export function findSmallTargets(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const REACH = 21;
    const CONTROLS = 'a[href], button, input, select, textarea, summary, [role="radio"], [role="checkbox"], [role="tab"]';

    const isInSentence = (control: Element): boolean => {
      const inline = getComputedStyle(control).display === 'inline';
      return inline && control.parentElement?.textContent.trim() !== control.textContent.trim();
    };
    const canBeUsed = (control: Element): boolean =>
      control.checkVisibility({ visibilityProperty: true }) &&
      control.clientWidth + control.clientHeight > 2 &&
      control.closest('[inert], [aria-hidden="true"], [data-slot="skip-link"]') === null &&
      !control.matches(':disabled');
    const answersAt = (control: Element, x: number, y: number): boolean => {
      const hit = document.elementFromPoint(x, y);
      if (hit === null) return false;
      const label = hit.closest('label');
      return control.contains(hit) || (label !== null && (label.contains(control) || label.htmlFor === control.id));
    };

    return [...document.querySelectorAll(CONTROLS)]
      .filter((control) => canBeUsed(control) && !isInSentence(control))
      .filter((control) => {
        control.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
        const { left, top, width, height } = control.getBoundingClientRect();
        const [x, y] = [left + width / 2, top + height / 2];
        const around = [[x, y - REACH], [x, y + REACH], [x - REACH, y], [x + REACH, y]] as const;
        return !around.every(([atX, atY]) => answersAt(control, atX, atY));
      })
      .map((control) => control.outerHTML.slice(0, 160));
  });
}
