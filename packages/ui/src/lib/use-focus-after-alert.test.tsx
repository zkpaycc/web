// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createRoot } from 'react-dom/client';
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

function nextChangeOf(element: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      observer.disconnect();
      resolve();
    });
    observer.observe(element, { childList: true, subtree: true });
  });
}

describe('useFocusAfterAlert', () => {
  afterEach(cleanup);

  it('hands on the focus of a button that goes away with its alert', () => {
    const { rerender } = render(<Page hasAlert />);
    screen.getByRole('button', { name: 'Try again' }).focus();

    rerender(<Page hasAlert={false} />);

    expect(document.activeElement).toBe(screen.getByText('Balance'));
  });

  it('hands it on in the update that takes the alert away, and not a moment later', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);
    const alertShown = nextChangeOf(container);
    root.render(<Page hasAlert />);
    await alertShown;
    screen.getByRole('button', { name: 'Try again' }).focus();

    const alertGone = nextChangeOf(container);
    root.render(<Page hasAlert={false} />);
    await alertGone;
    const focused = document.activeElement?.textContent;
    root.unmount();
    container.remove();

    expect(focused).toBe('Balance');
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
