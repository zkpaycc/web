// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { focusTarget } from '@zkpay/ui/lib/focus-target';

const element = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`No ${selector}`);
  return found;
};

beforeEach(() => {
  document.body.innerHTML = '<h1>Paid</h1><div tabindex="0">Table</div><button>Next</button>';
});

afterEach(() => {
  document.body.replaceChildren();
});

describe('focusTarget', () => {
  it('puts the focus on an element that a keyboard does not stop at, only until the focus moves on', () => {
    focusTarget(element('h1'));
    expect(document.activeElement).toBe(element('h1'));

    element('button').focus();
    expect(element('h1').hasAttribute('tabindex')).toBe(false);
  });

  it('leaves the focus where it is when the element has left the page', () => {
    element('button').focus();

    focusTarget(null);

    expect(document.activeElement).toBe(element('button'));
  });

  it('leaves an element that a keyboard stops at as it is', () => {
    focusTarget(element('div'));
    expect(document.activeElement).toBe(element('div'));

    element('button').focus();
    expect(element('div').tabIndex).toBe(0);
  });
});
