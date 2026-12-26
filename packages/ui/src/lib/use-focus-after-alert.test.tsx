// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useFocusAfterAlert } from '@zkpay/ui/lib/use-focus-after-alert';

function Page({ hasAlert }: { readonly hasAlert: boolean }) {
  const successor = useFocusAfterAlert(hasAlert);
  return (
    <>
      <button>Settings</button>
      {hasAlert ? <button>Try again</button> : null}
      <div ref={successor}>Balance</div>
    </>
  );
}

describe('useFocusAfterAlert', () => {
  afterEach(cleanup);

  it('hands on the focus of a button that goes away with its alert', () => {
    const { rerender } = render(<Page hasAlert />);
    screen.getByRole('button', { name: 'Try again' }).focus();

    rerender(<Page hasAlert={false} />);

    expect(document.activeElement).toBe(screen.getByText('Balance'));
  });

  it('leaves the focus alone when it is somewhere else', () => {
    const { rerender } = render(<Page hasAlert />);
    const settings = screen.getByRole('button', { name: 'Settings' });
    settings.focus();

    rerender(<Page hasAlert={false} />);

    expect(document.activeElement).toBe(settings);
  });

  it('takes no focus on a page that had no alert', () => {
    const { rerender } = render(<Page hasAlert={false} />);

    rerender(<Page hasAlert={false} />);

    expect(document.activeElement).toBe(document.body);
  });
});
