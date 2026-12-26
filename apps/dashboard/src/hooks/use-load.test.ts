// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useLoad } from './use-load.ts';

type Load = (signal: AbortSignal) => Promise<string>;

function renderLoad(first: { key: string; load: Load }) {
  return renderHook(({ key, load }) => useLoad(key, load), { initialProps: first });
}

describe('useLoad', () => {
  it('is loading until the answer comes', async () => {
    const { result } = renderLoad({ key: 'a', load: () => Promise.resolve('data of a') });

    expect(result.current.state).toEqual({ status: 'loading' });
    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'ready', data: 'data of a' });
    });
  });

  it('says why it failed, and loads again on request', async () => {
    const load = vi.fn<Load>().mockRejectedValueOnce(new Error('No answer')).mockResolvedValue('data');
    const { result } = renderLoad({ key: 'a', load });
    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'failed', message: 'No answer' });
    });

    let retry = Promise.resolve();
    act(() => {
      retry = result.current.reload();
    });
    expect(result.current.state).toEqual({ status: 'loading' });
    await act(() => retry);

    expect(result.current.state).toEqual({ status: 'ready', data: 'data' });
  });

  it('keeps the data on screen while it loads again', async () => {
    const load = vi.fn<Load>().mockResolvedValueOnce('old').mockResolvedValue('new');
    const { result } = renderLoad({ key: 'a', load });
    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'ready', data: 'old' });
    });

    let again = Promise.resolve();
    act(() => {
      again = result.current.reload();
    });
    expect(result.current.state).toEqual({ status: 'ready', data: 'old' });
    await act(() => again);

    expect(result.current.state).toEqual({ status: 'ready', data: 'new' });
  });

  it('never shows the data of one key under another', async () => {
    const answers: Record<string, (data: string) => void> = {};
    const signals: Record<string, AbortSignal> = {};
    const loadOf =
      (key: string): Load =>
      (signal) => {
        signals[key] = signal;
        return new Promise((resolve) => {
          answers[key] = resolve;
        });
      };
    const { result, rerender } = renderLoad({ key: 'a', load: loadOf('a') });

    rerender({ key: 'b', load: loadOf('b') });
    expect(signals['a']?.aborted).toBe(true);
    await act(async () => {
      answers['a']?.('data of a');
      await Promise.resolve();
    });
    expect(result.current.state).toEqual({ status: 'loading' });

    await act(async () => {
      answers['b']?.('data of b');
      await Promise.resolve();
    });
    expect(result.current.state).toEqual({ status: 'ready', data: 'data of b' });
  });

  it('drops an answer that comes after the one to a later request', async () => {
    const answers: ((data: string) => void)[] = [];
    const { result } = renderLoad({ key: 'a', load: () => new Promise((resolve) => answers.push(resolve)) });
    act(() => {
      void result.current.reload();
    });

    await act(async () => {
      answers[1]?.('new');
      await Promise.resolve();
      answers[0]?.('old');
      await Promise.resolve();
    });

    expect(result.current.state).toEqual({ status: 'ready', data: 'new' });
  });

  it('is loading in the very first render of a new key', async () => {
    const seen: string[] = [];
    const { result, rerender } = renderHook(
      ({ key }) => {
        const { state } = useLoad(key, () => Promise.resolve(`data of ${key}`));
        seen.push(`${key}: ${state.status === 'ready' ? state.data : state.status}`);
        return state;
      },
      { initialProps: { key: 'a' } },
    );
    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });

    rerender({ key: 'b' });
    await waitFor(() => {
      expect(result.current).toEqual({ status: 'ready', data: 'data of b' });
    });

    expect(seen).not.toContain('b: data of a');
  });

  it('calls the request off when the screen closes', () => {
    let request: AbortSignal | undefined;
    const { unmount } = renderLoad({
      key: 'a',
      load: (signal) => {
        request = signal;
        return new Promise(() => undefined);
      },
    });

    unmount();

    expect(request?.aborted).toBe(true);
  });
});
