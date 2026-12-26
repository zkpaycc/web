const PATIENCE_MS = 4_000;

export interface Timer {
  readonly set: (ms: number, run: () => void) => void;
  readonly clear: () => void;
}

export function createTimer(): Timer {
  let handle: ReturnType<typeof setTimeout> | undefined;
  const clear = (): void => {
    clearTimeout(handle);
  };
  return {
    set: (ms, run) => {
      clear();
      handle = setTimeout(run, ms);
    },
    clear,
  };
}

/** Reports `undefined` when nobody has answered after four seconds, and still the answer when it comes later. */
export async function answerInTime<Answer>(
  question: Promise<Answer>,
  stopped: AbortSignal,
  report: (answer: Answer | undefined) => void,
): Promise<void> {
  const patience = createTimer();
  patience.set(PATIENCE_MS, () => {
    report(undefined);
  });
  stopped.addEventListener('abort', patience.clear);
  try {
    const answer = await question;
    if (!stopped.aborted) report(answer);
  } finally {
    patience.clear();
  }
}

/** Differs from page to page, so that they don't all come back at once. */
export function backoff(firstMs: number, longestMs: number, failures: number): number {
  const ms = Math.min(longestMs, firstMs * 2 ** failures);
  return ms / 2 + Math.random() * (ms / 2);
}
