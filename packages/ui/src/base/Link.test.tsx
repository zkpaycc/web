// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUiStrings } from '../../../i18n/src/messages.ts';
import { Link, UiProvider, type LinkProps } from '../index.ts';

const HREF = '/payments';

function renderLink(props: Partial<LinkProps> = {}): HTMLElement {
  render(
    <UiProvider strings={createUiStrings('en')}>
      <Link href={HREF} {...props}>
        Payments
      </Link>
    </UiProvider>,
  );
  return screen.getByRole('link');
}

/** Whether the click is left to the browser. It is stopped after that, because jsdom has no pages. */
function click(link: HTMLElement, init: MouseEventInit = {}): boolean {
  let isLeftToBrowser = false;
  const atTheEnd = (event: Event): void => {
    isLeftToBrowser = !event.defaultPrevented;
    event.preventDefault();
  };
  window.addEventListener('click', atTheEnd, { once: true });
  fireEvent.click(link, init);
  return isLeftToBrowser;
}

describe('Link', () => {
  afterEach(cleanup);

  it('opens inside the app, without loading the page again', () => {
    const onNavigate = vi.fn<(href: string) => void>();
    const link = renderLink({ onNavigate });

    expect(click(link)).toBe(false);
    expect(onNavigate.mock.calls).toEqual([[HREF]]);
  });

  it.each([
    ['the middle button', { button: 1 }],
    ['Cmd', { metaKey: true }],
    ['Ctrl', { ctrlKey: true }],
    ['Shift', { shiftKey: true }],
    ['Alt', { altKey: true }],
  ])('leaves a click with %s to the browser', (_, init) => {
    const onNavigate = vi.fn<(href: string) => void>();
    const link = renderLink({ onNavigate });

    expect(click(link, init)).toBe(true);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('is an ordinary link without onNavigate', () => {
    expect(click(renderLink())).toBe(true);
  });

  it('says which page is open', () => {
    expect(renderLink({ current: true }).getAttribute('aria-current')).toBe('page');
  });

  it('can look like a button and still be a link', () => {
    expect(renderLink({ buttonVariant: 'primary' }).className).toBe('zk-btn zk-btn--primary');
  });
});
