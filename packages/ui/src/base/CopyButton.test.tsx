// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUiStrings } from '../../../i18n/src/messages.ts';
import { CopyButton, UiProvider } from '../index.ts';

const CSV = 'id,amount\n1,25000000';

const accept = (): Promise<void> => Promise.resolve();
const refuse = (): Promise<void> => Promise.reject(new DOMException('Denied', 'NotAllowedError'));

function stubClipboard(clipboard: Partial<Clipboard> | undefined): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
}

function copyCsv(value = CSV): ReactElement {
  return (
    <UiProvider strings={createUiStrings('en')}>
      <CopyButton value={value} label="Copy CSV" />
    </UiProvider>
  );
}

function pressCopy(): Promise<void> {
  return act(async () => {
    fireEvent.click(screen.getByRole('button'));
    await Promise.resolve();
  });
}

function getField(): HTMLTextAreaElement {
  return screen.getByRole<HTMLTextAreaElement>('textbox', {
    name: 'Copy CSV',
    description: 'Press Ctrl+C (Cmd+C on a Mac) or long-press to copy',
  });
}

function selectedText(): string {
  const field = getField();
  return document.activeElement === field ? field.value.slice(field.selectionStart, field.selectionEnd) : '';
}

describe('CopyButton', () => {
  let view: RenderResult;

  beforeEach(() => {
    vi.useFakeTimers();
    view = render(copyCsv());
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    stubClipboard(undefined);
  });

  it('copies the value and says so', async () => {
    const writeText = vi.fn(accept);
    stubClipboard({ writeText });
    await pressCopy();

    expect(screen.getByRole('button').textContent).toBe('Copied');
    expect(writeText).toHaveBeenCalledWith(CSV);
    expect(screen.getByRole('status').textContent).toBe('Copied: Copy CSV');
  });

  it('says so for a while after the last of several presses', async () => {
    stubClipboard({ writeText: accept });
    for (let press = 0; press < 2; press += 1) {
      await pressCopy();
      await act(() => vi.advanceTimersByTimeAsync(1500));
    }
    expect(screen.getByRole('button').textContent).toBe('Copied');

    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(screen.getByRole('button').textContent).toBe('Copy CSV');
  });

  describe('when the browser does not copy', () => {
    it.each([
      ['refuses', { writeText: refuse }],
      ['has no clipboard, as on a page without https', undefined],
    ])('shows the whole value, already selected, if it %s', async (_case, clipboard) => {
      stubClipboard(clipboard);
      await pressCopy();

      expect(selectedText()).toBe(CSV);
      expect(getField().readOnly).toBe(true);
    });

    it('selects the value again on the next press, also when it has changed', async () => {
      stubClipboard({ writeText: refuse });
      await pressCopy();
      getField().blur();
      view.rerender(copyCsv('id,amount\n2,5'));
      await pressCopy();

      expect(selectedText()).toBe('id,amount\n2,5');
    });

    it('takes the field away once a copy works', async () => {
      stubClipboard({ writeText: refuse });
      await pressCopy();
      stubClipboard({ writeText: accept });
      await pressCopy();

      expect(screen.getByRole('button').textContent).toBe('Copied');
      expect(screen.queryByRole('textbox')).toBeNull();
    });

    it('keeps the field when an earlier copy worked', async () => {
      stubClipboard({ writeText: accept });
      await pressCopy();
      stubClipboard({ writeText: refuse });
      await pressCopy();
      await act(() => vi.advanceTimersByTimeAsync(5000));

      expect(selectedText()).toBe(CSV);
    });

    it('tells the browser not to save the value, which can be an API key', async () => {
      stubClipboard({ writeText: refuse });
      await pressCopy();

      expect(getField().autocomplete).toBe('off');
    });
  });
});
