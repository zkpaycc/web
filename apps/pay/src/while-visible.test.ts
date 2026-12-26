// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setPageHidden } from '../test/page.ts';
import { repeatWhileVisible, type Repetition } from './while-visible.ts';

const SECOND = 1_000;

describe('repeatWhileVisible', () => {
  const task = vi.fn<(stopped: AbortSignal) => Promise<number>>();
  const fail = vi.fn<(error: unknown) => void>();
  const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
  let repetition: Repetition;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    task.mockResolvedValue(5 * SECOND);
    repetition = repeatWhileVisible(task, fail);
    await pass(0);
  });

  afterEach(() => {
    repetition.stop();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('runs the task at once, and again after the pause that it asks for', async () => {
    expect(task).toHaveBeenCalledTimes(1);
    task.mockResolvedValue(60 * SECOND);

    await pass(5 * SECOND);
    expect(task).toHaveBeenCalledTimes(2);
    await pass(59 * SECOND);
    expect(task).toHaveBeenCalledTimes(2);
    await pass(SECOND);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it('never runs twice at the same time, and once more when it was asked to meanwhile', async () => {
    const slow = Promise.withResolvers<number>();
    task.mockReturnValueOnce(slow.promise);
    repetition.runNow();
    repetition.runNow();
    repetition.runNow();
    expect(task).toHaveBeenCalledTimes(2);

    slow.resolve(5 * SECOND);
    await pass(0);

    expect(task).toHaveBeenCalledTimes(3);
  });

  it('counts the pause from the last run when it was asked for one in between', async () => {
    await pass(4 * SECOND);
    repetition.runNow();
    await pass(4 * SECOND);
    expect(task).toHaveBeenCalledTimes(2);

    await pass(SECOND);

    expect(task).toHaveBeenCalledTimes(3);
  });

  it('rests while nobody can see the page, and goes on at once when somebody does', async () => {
    setPageHidden(true);
    await pass(600 * SECOND);
    expect(task).toHaveBeenCalledTimes(1);

    setPageHidden(false);

    expect(task).toHaveBeenCalledTimes(2);
  });

  it('starts no pause when the page was hidden during a run', async () => {
    const slow = Promise.withResolvers<number>();
    task.mockReturnValueOnce(slow.promise);
    repetition.runNow();
    setPageHidden(true);

    slow.resolve(SECOND);
    await pass(600 * SECOND);

    expect(task).toHaveBeenCalledTimes(2);
  });

  it('leaves nothing behind once it is stopped', async () => {
    const [stopped] = task.mock.calls[0] ?? [];
    repetition.stop();

    repetition.runNow();
    setPageHidden(false);
    await pass(600 * SECOND);

    expect(stopped?.aborted).toBe(true);
    expect(task).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('hands on an error of the task', async () => {
    const error = new Error('unexpected');
    task.mockRejectedValueOnce(error);

    repetition.runNow();
    await pass(0);

    expect(fail).toHaveBeenCalledExactlyOnceWith(error);
  });
});
