import { fireEvent, screen, within } from '@testing-library/react';

export function button(name: string | RegExp): HTMLButtonElement {
  return screen.getByRole('button', { name });
}

export function click(name: string | RegExp): void {
  fireEvent.click(button(name));
}

/** Clicks as soon as the button is there and can be pressed. */
export async function clickWhenReady(name: string | RegExp): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name }));
}

export function follow(name: string | RegExp): void {
  fireEvent.click(screen.getByRole('link', { name }));
}

/** Types into a field or picks an option of a list. */
export function fill(label: string | RegExp, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

export function valueOf(label: string | RegExp): string {
  return screen.getByLabelText<HTMLInputElement>(label).value;
}

/** Waits for the text that the owner has to check, and signs it. */
export async function signShownText(): Promise<string> {
  const dialog = await screen.findByRole('dialog', { name: 'Check what you sign' });
  const text = dialog.querySelector('pre')?.textContent ?? '';
  fireEvent.click(within(dialog).getByRole('button', { name: 'Sign with my wallet' }));
  return text;
}

/** Says yes to the question that a button asks first. */
export function confirm(question: string | RegExp, answer: string): void {
  const dialog = screen.getByRole('dialog', { name: question });
  fireEvent.click(within(dialog).getByRole('button', { name: answer }));
}

/** The rows of a table, without its head, as the texts of their cells. */
export function rowsOf(caption: string | RegExp): readonly (readonly string[])[] {
  const table = screen.getByRole('table', { name: caption });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent));
}

export function heading(): string {
  return screen.getByRole('heading', { level: 1 }).textContent;
}
