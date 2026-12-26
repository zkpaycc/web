// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAnswer, type Question } from './answers.ts';

const pass = (ms: number): Promise<unknown> => act(() => vi.advanceTimersByTimeAsync(ms));
const shown = (): string | null => screen.getByRole('paragraph').textContent;

function Shown({ ask }: { readonly ask: Question<string> | undefined }) {
  const answered = useAnswer(ask);
  return <p>{answered.kind === 'answered' ? answered.answer : answered.kind}</p>;
}

describe('useAnswer', () => {
  let answer: (text: string | undefined) => Promise<unknown>;
  const ask = vi.fn<Question<string>>();

  beforeEach(() => {
    vi.useFakeTimers();
    const { promise, resolve } = Promise.withResolvers<string | undefined>();
    ask.mockReset().mockReturnValue(promise);
    answer = (text) => {
      resolve(text);
      return pass(0);
    };
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('asks once, and has the answer when it is there', async () => {
    const { rerender } = render(<Shown ask={ask} />);
    expect(shown()).toBe('pending');

    await answer('yes');
    expect(shown()).toBe('yes');
    rerender(<Shown ask={ask} />);

    expect(shown()).toBe('yes');
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('stops waiting after four seconds, and still takes an answer that comes later', async () => {
    render(<Shown ask={ask} />);
    await pass(4_000);
    expect(shown()).toBe('silent');

    await answer('yes');

    expect(shown()).toBe('yes');
  });

  it('knows at once that nobody has an answer', async () => {
    render(<Shown ask={ask} />);
    await answer(undefined);

    expect(shown()).toBe('silent');
  });

  it('forgets the answer to another question', async () => {
    const { rerender } = render(<Shown ask={() => Promise.resolve('about one payment')} />);
    await pass(0);
    expect(shown()).toBe('about one payment');

    rerender(<Shown ask={ask} />);
    expect(shown()).toBe('pending');
    await answer('about another');

    expect(shown()).toBe('about another');
  });

  it('lets go of a question once nobody waits for the answer', () => {
    const { unmount } = render(<Shown ask={ask} />);
    const [left] = ask.mock.calls[0] ?? [];
    expect(left?.aborted).toBe(false);

    unmount();

    expect(left?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('asks nothing without a question', async () => {
    render(<Shown ask={undefined} />);
    await pass(60_000);

    expect(shown()).toBe('pending');
    expect(vi.getTimerCount()).toBe(0);
  });
});
