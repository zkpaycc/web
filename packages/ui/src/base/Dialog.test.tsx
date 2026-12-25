// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUiStrings } from '../../../i18n/src/messages.ts';
import { Dialog, UiProvider, useAnnounce } from '../index.ts';

function AnnounceButton(): ReactElement {
  const announce = useAnnounce();
  return (
    <button
      type="button"
      onClick={() => {
        announce('Copied');
      }}
    >
      Copy
    </button>
  );
}

describe('Dialog', () => {
  afterEach(cleanup);

  it.each([
    ['itself', <Dialog open onClose={vi.fn()} title="Details"><AnnounceButton /></Dialog>],
    ['the page behind it', <><AnnounceButton /><Dialog open onClose={vi.fn()} title="Details">Text</Dialog></>],
  ])('reads out what %s announces, because a screen reader hears only the open dialog', async (_source, page) => {
    render(<UiProvider strings={createUiStrings('en')}>{page}</UiProvider>);
    const liveRegion = within(screen.getByRole('dialog', { name: 'Details' })).getByRole('status');

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));

    await waitFor(() => {
      expect(liveRegion.textContent).toBe('Copied');
    });
  });
});
