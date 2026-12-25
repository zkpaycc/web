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

  it('announces within itself, because a screen reader hears nothing else of the page while it is open', async () => {
    render(
      <UiProvider strings={createUiStrings('en')}>
        <Dialog open onClose={vi.fn()} title="Details">
          <AnnounceButton />
        </Dialog>
      </UiProvider>,
    );
    const liveRegion = within(screen.getByRole('dialog', { name: 'Details' })).getByRole('status');

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));

    await waitFor(() => {
      expect(liveRegion.textContent).toBe('Copied');
    });
  });
});
