// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore, createWritableStore, useStore, type Store, type StoreControls } from './store.ts';

describe('a store', () => {
  it('tells its listeners about a new value only', () => {
    const store = createWritableStore('a');
    const listener = vi.fn();
    store.subscribe(listener);

    store.set('a');
    expect(listener).not.toHaveBeenCalled();
    store.set('b');

    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).toBe('b');
  });

  describe('that is kept up to date while somebody listens', () => {
    const stop = vi.fn();
    const start = vi.fn<(controls: StoreControls<string>) => () => void>();
    let store: Store<string>;
    let controls: StoreControls<string>;

    beforeEach(() => {
      vi.clearAllMocks();
      start.mockImplementation((given) => {
        controls = given;
        return stop;
      });
      store = createStore<string>('first', start);
    });

    it('starts once for all of its listeners', () => {
      expect(start).not.toHaveBeenCalled();

      store.subscribe(() => undefined);
      store.subscribe(() => undefined);

      expect(start).toHaveBeenCalledTimes(1);
    });

    it('stops when the last listener leaves', () => {
      const [leaveFirst, leaveLast] = [store.subscribe(() => undefined), store.subscribe(() => undefined)];

      leaveFirst();
      expect(stop).not.toHaveBeenCalled();
      leaveLast();

      expect(stop).toHaveBeenCalledTimes(1);
    });

    it('starts again for the next listener', () => {
      store.subscribe(() => undefined)();

      store.subscribe(() => undefined);

      expect(start).toHaveBeenCalledTimes(2);
    });

    it('ignores what comes after it stopped', () => {
      const leave = store.subscribe(() => undefined);
      leave();

      controls.set('late');
      controls.fail(new Error('late'));

      expect(store.getSnapshot()).toBe('first');
    });
  });
});

describe('a component that reads a store', () => {
  class Boundary extends Component<{ readonly children: ReactNode }, { readonly message?: string }> {
    override state: { readonly message?: string } = {};

    static getDerivedStateFromError(error: Error) {
      return { message: error.message };
    }

    override render() {
      return this.state.message ?? this.props.children;
    }
  }

  function Reader({ store }: { readonly store: Store<string> }) {
    return useStore(store);
  }

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('hands an error of the store to the error boundary around it', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const store = createWritableStore('fine');
    render(
      <Boundary>
        <Reader store={store} />
      </Boundary>,
    );
    expect(screen.getByText('fine')).toBeDefined();

    act(() => {
      store.fail(new Error('A bug'));
    });

    expect(screen.getByText('A bug')).toBeDefined();
  });
});
