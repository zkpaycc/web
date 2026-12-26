// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PasteButton } from '@zkpay/ui/components/paste-button';
import { uiEn } from '../../../i18n/src/ui.en.ts';
import { stubClipboard } from '../../test/clipboard.ts';
import { renderInEnglish } from '../../test/render.tsx';

describe('PasteButton', () => {
  const onPaste = vi.fn<(text: string) => void>();

  beforeEach(() => {
    onPaste.mockReset();
    renderInEnglish(<PasteButton onPaste={onPaste} />);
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
    expect(screen.queryByText(uiEn.pasteByHand)).not.toBeNull();
    expect(onPaste).not.toHaveBeenCalled();
  });
});
