import { afterEach, beforeEach, vi } from 'vitest';

/** The fake timers of vitest leave out `AbortSignal.timeout`. */
export function useTestClock(): void {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((milliseconds) => {
      const controller = new AbortController();
      setTimeout(() => {
        controller.abort(new DOMException('Too slow', 'TimeoutError'));
      }, milliseconds);
      return controller.signal;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
}

export async function passSeconds(count: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(count * 1000);
}
