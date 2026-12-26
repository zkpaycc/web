// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@zkpay/ui/components/dialog';
import { useAnnounce, useUiStrings } from '@zkpay/ui/components/ui-provider';
import { renderInEnglish } from '../../test/render.tsx';

function RemoveButton() {
  const announce = useAnnounce();
  return (
    <button
      onClick={() => {
        announce('Payment removed');
      }}
    >
      Remove
    </button>
  );
}

const remove = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
};

describe('what the app announces', () => {
  afterEach(cleanup);

  it('is new to a screen reader each time, also when the words are the same', () => {
    renderInEnglish(<RemoveButton />);
    const region = screen.getByRole('status');

    remove();
    const [first] = region.childNodes;
    remove();

    expect(region.textContent).toBe('Payment removed');
    expect(region.contains(first ?? null)).toBe(false);
  });

  it('is not said again by a dialog that opens later', () => {
    renderInEnglish(
      <>
        <RemoveButton />
        <Dialog>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogTitle>Payment details</DialogTitle>
            <RemoveButton />
          </DialogContent>
        </Dialog>
      </>,
    );
    remove();
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const region = within(screen.getByRole('dialog')).getByRole('status');
    expect(region.textContent).toBe('');

    remove();
    expect(region.textContent).toBe('Payment removed');
  });

  it('does not draw the rest of the page again', () => {
    const drawn = vi.fn();
    function Heading() {
      drawn();
      return <h1>{useUiStrings().close}</h1>;
    }
    renderInEnglish(
      <>
        <Heading />
        <RemoveButton />
      </>,
    );

    remove();

    expect(screen.getByRole('status').textContent).toBe('Payment removed');
    expect(drawn).toHaveBeenCalledOnce();
  });
});
