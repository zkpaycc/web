import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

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

export function catchJsonDownload(): () => Promise<unknown> {
  const files: Blob[] = [];
  Object.assign(URL, { createObjectURL: (file: Blob) => `blob:${String(files.push(file))}` });
  return async () => JSON.parse((await files[0]?.text()) ?? '') as unknown;
}

export function press(name: string | RegExp): void {
  const button = screen.getByRole('button', { name });
  button.focus();
  fireEvent.click(button);
}

export async function pressOnceThere(name: string): Promise<void> {
  await screen.findByRole('button', { name });
  press(name);
}
