import { useState } from 'react';

interface Action {
  readonly run: (work: () => Promise<void>) => void;
  readonly isRunning: boolean;
  readonly error: string | undefined;
}

export function useAction(): Action {
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string>();

  const run = (work: () => Promise<void>): void => {
    setIsRunning(true);
    setError(undefined);
    work()
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'That did not work. Try again.');
      })
      .finally(() => {
        setIsRunning(false);
      });
  };
  return { run, isRunning, error };
}
