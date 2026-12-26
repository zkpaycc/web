import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, vi } from 'vitest';

export function setPageHidden(isHidden: boolean): void {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(isHidden);
  document.dispatchEvent(new Event('visibilitychange'));
}

export function addressesInView(): readonly string[] {
  const addresses = document.querySelectorAll('[data-slot="address-groups"]');
  return Array.from(addresses, ({ textContent }) => textContent);
}

export function payControls(): readonly Element[] {
  return Array.from(document.querySelectorAll('[data-pay-control]'));
}

export function pageText(): string {
  return document.body.textContent;
}

/** A screen reader is told a moment after the page has changed. */
export function hears(text: string | RegExp): Promise<void> {
  return waitFor(() => {
    const regionOfThePage = screen.getAllByRole('status').at(-1);
    expect(regionOfThePage?.textContent).toMatch(text);
  });
}

export function focusMovesTo(find: () => Element): Promise<void> {
  return waitFor(() => {
    expect(document.activeElement).toBe(find());
  });
}

/** Presses a button the way a keyboard does, which has to reach it first. */
export function press(name: string | RegExp): void {
  const button = screen.getByRole('button', { name });
  button.focus();
  fireEvent.click(button);
}

/** For a button that the page loads after its first screen. */
export async function pressOnceThere(name: string): Promise<void> {
  await screen.findByRole('button', { name });
  press(name);
}
