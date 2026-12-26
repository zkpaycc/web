import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answerInTime, backoff, createTimer } from './timer.ts';

const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('runs only what a timer was set to last', async () => {
  const [first, last] = [vi.fn(), vi.fn()];
  const timer = createTimer();
  timer.set(1_000, first);
  timer.set(2_000, last);

  await pass(5_000);

  expect(first).not.toHaveBeenCalled();
  expect(last).toHaveBeenCalledTimes(1);
});

describe('answerInTime', () => {
  const report = vi.fn<(answer: string | undefined) => void>();
  let stopped: AbortController;
  let answer: (text: string) => void;
  let refuse: (error: Error) => void;
  let isOver: Promise<void>;

  beforeEach(() => {
    report.mockReset();
    stopped = new AbortController();
    const question = Promise.withResolvers<string>();
    answer = question.resolve;
    refuse = question.reject;
    isOver = answerInTime(question.promise, stopped.signal, report);
  });

  it('reports an answer once', async () => {
    answer('yes');
    await isOver;
    await pass(10_000);

    expect(report.mock.calls).toEqual([['yes']]);
  });

  it('reports that there is none after four seconds, and still the answer that comes later', async () => {
    await pass(3_999);
    expect(report).not.toHaveBeenCalled();
    await pass(1);
    expect(report.mock.calls).toEqual([[undefined]]);

    answer('yes');
    await isOver;

    expect(report.mock.calls).toEqual([[undefined], ['yes']]);
  });

  it('reports nothing to somebody who has left', async () => {
    stopped.abort();
    expect(vi.getTimerCount()).toBe(0);

    answer('yes');
    await isOver;

    expect(report).not.toHaveBeenCalled();
  });

  it('leaves an error to its caller', async () => {
    refuse(new Error('A bug'));

    await expect(isOver).rejects.toThrow('A bug');
    expect(vi.getTimerCount()).toBe(0);
  });
});

it('waits longer after each failure, up to a limit, and never as long as another page', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(1);
  const longest = [0, 1, 2, 3, 9].map((failures) => backoff(1_000, 5_000, failures));
  random.mockReturnValue(0);
  const shortest = [0, 1, 2, 3, 9].map((failures) => backoff(1_000, 5_000, failures));

  expect(longest).toEqual([1_000, 2_000, 4_000, 5_000, 5_000]);
  expect(shortest).toEqual([500, 1_000, 2_000, 2_500, 2_500]);
});
