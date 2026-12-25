// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUiStrings } from '../../../i18n/src/messages.ts';
import { PasteButton, UiProvider } from '../index.ts';

const HINT = 'Press Ctrl+V (Cmd+V on a Mac) or long-press in the field to paste';

function stubClipboard(clipboard: Partial<Clipboard> | undefined): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
}

describe('PasteButton', () => {
  const onPasteText = vi.fn<(text: string) => void>();

  beforeEach(() => {
    onPasteText.mockReset();
    render(
      <UiProvider strings={createUiStrings('en')}>
        <PasteButton onPasteText={onPasteText} />
      </UiProvider>,
    );
  });

  afterEach(() => {
    cleanup();
    stubClipboard(undefined);
  });

  it('hands over what is on the clipboard', async () => {
    stubClipboard({ readText: () => Promise.resolve('zkpay1abc') });
    fireEvent.click(screen.getByRole('button', { name: 'Paste' }));

    await vi.waitFor(() => {
      expect(onPasteText).toHaveBeenCalledWith('zkpay1abc');
    });
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it.each([
    ['refuses', { readText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')) }],
    ['has no clipboard, as on a page without https', undefined],
  ])('says how to paste by hand when the browser %s', async (_case, clipboard) => {
    stubClipboard(clipboard);
    fireEvent.click(screen.getByRole('button', { name: 'Paste' }));

    await vi.waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(HINT);
    });
    expect(screen.getAllByText(HINT)).toHaveLength(2);
    expect(onPasteText).not.toHaveBeenCalled();
  });
});
