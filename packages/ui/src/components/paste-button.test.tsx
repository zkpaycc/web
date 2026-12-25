// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PasteButton } from '@zkpay/ui/components/paste-button';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { uiEn } from '../../../i18n/src/ui.en.ts';

function stubClipboard(clipboard: Partial<Clipboard> | undefined): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
}

describe('PasteButton', () => {
  const onPaste = vi.fn<(text: string) => void>();

  beforeEach(() => {
    onPaste.mockReset();
    render(
      <UiProvider strings={uiEn}>
        <PasteButton onPaste={onPaste} />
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
      expect(onPaste).toHaveBeenCalledWith('zkpay1abc');
    });
    expect(screen.queryByText(uiEn.pasteByHand)).toBeNull();
  });

  it('leaves the field alone when the clipboard is empty', async () => {
    const readText = vi.fn(() => Promise.resolve(''));
    stubClipboard({ readText });
    fireEvent.click(screen.getByRole('button', { name: 'Paste' }));

    await vi.waitFor(() => {
      expect(readText).toHaveResolved();
    });
    expect(onPaste).not.toHaveBeenCalled();
  });

  it.each([
    ['refuses', { readText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')) }],
    ['has no clipboard, as on a page without https', undefined],
  ])('says how to paste by hand when the browser %s', async (_case, clipboard) => {
    stubClipboard(clipboard);
    fireEvent.click(screen.getByRole('button', { name: 'Paste' }));

    await vi.waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(uiEn.pasteByHand);
    });
    expect(screen.getAllByText(uiEn.pasteByHand)).toHaveLength(2);
    expect(onPaste).not.toHaveBeenCalled();
  });
});
