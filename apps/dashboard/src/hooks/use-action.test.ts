// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useAction } from './use-action.ts';

type Perform = (name: string) => Promise<void>;

describe('useAction', () => {
  it('is busy until it is done, and starts once however often it is pressed', async () => {
    let finish = (): void => undefined;
    const perform = vi.fn<Perform>().mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { result } = renderHook(() => useAction(perform));

    act(() => {
      result.current.run('first');
      result.current.run('second');
    });
    expect(result.current.busy).toBe(true);
    expect(perform.mock.calls).toEqual([['first']]);

    await act(async () => {
      finish();
      await Promise.resolve();
    });
    expect(result.current).toMatchObject({ busy: false, error: undefined });
  });

  it('says why it failed, until it runs again', async () => {
    const perform = vi.fn<Perform>().mockRejectedValueOnce(new Error('Refused')).mockResolvedValue();
    const { result } = renderHook(() => useAction(perform));

    await act(async () => {
      result.current.run('first');
      await Promise.resolve();
    });
    expect(result.current).toMatchObject({ busy: false, error: 'Refused' });

    await act(async () => {
      result.current.run('second');
      await Promise.resolve();
    });
    expect(result.current.error).toBeUndefined();
  });

  it.each([
    ['a plain object, as wallets do', { code: 4001, message: 'User rejected the request.' }, 'User rejected the request.'],
    ['nothing that has words', undefined, 'Something went wrong. Try again.'],
  ])('has words when it fails with %s', async (_, reason, words) => {
    const perform = vi.fn<() => Promise<void>>().mockRejectedValue(reason);
    const { result } = renderHook(() => useAction(perform));

    await act(async () => {
      result.current.run();
      await Promise.resolve();
    });

    expect(result.current.error).toBe(words);
  });
});
