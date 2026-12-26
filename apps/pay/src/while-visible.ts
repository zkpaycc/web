import { createTimer } from './timer.ts';

export interface Repetition {
  /** Runs the task at once, or once more right after the run that is going on. */
  readonly runNow: () => void;
  readonly stop: () => void;
}

/**
 * Runs a task at once, and again after the pause in milliseconds that it resolves with. Rests while nobody can see the
 * page, and goes on the moment somebody does.
 */
export function repeatWhileVisible(
  task: (stopped: AbortSignal) => Promise<number>,
  fail: (error: unknown) => void,
): Repetition {
  const nextRun = createTimer();
  const stopped = new AbortController();
  const { signal } = stopped;
  let isRunning = false;
  let requests = 0;

  const run = async (): Promise<void> => {
    nextRun.clear();
    isRunning = true;
    const requestsBefore = requests;
    const pauseMs = await task(signal);
    isRunning = false;
    if (signal.aborted || document.hidden) return;
    if (requests > requestsBefore) runNow();
    else nextRun.set(pauseMs, runNow);
  };
  const runNow = (): void => {
    if (isRunning) requests += 1;
    else if (!signal.aborted) run().catch(fail);
  };

  const onVisibilityChange = (): void => {
    if (document.hidden) nextRun.clear();
    else runNow();
  };
  document.addEventListener('visibilitychange', onVisibilityChange, { signal });
  runNow();

  return {
    runNow,
    stop: () => {
      stopped.abort();
      nextRun.clear();
    },
  };
}
