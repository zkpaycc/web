import { useMemo } from 'react';
import { createStore, createWritableStore, useStore, type Store } from './store.ts';
import { answerInTime } from './timer.ts';

/** Undefined when nobody has an answer. */
export type Question<Answer> = (left: AbortSignal) => Promise<Answer | undefined>;

/** Silent as soon as nobody has an answer, and after four seconds without one. A late answer still counts. */
export type Answered<Answer> =
  | { readonly kind: 'pending' }
  | { readonly kind: 'silent' }
  | { readonly kind: 'answered'; readonly answer: Answer };

const PENDING = { kind: 'pending' } as const;
const NOT_ASKED = createWritableStore(PENDING);

function askOnce<Answer>(ask: Question<Answer>): Store<Answered<Answer>> {
  return createStore<Answered<Answer>>(PENDING, ({ set, fail }) => {
    const left = new AbortController();
    answerInTime(ask(left.signal), left.signal, (answer) => {
      set(answer === undefined ? { kind: 'silent' } : { kind: 'answered', answer });
    }).catch(fail);
    return () => {
      left.abort();
    };
  });
}

/** `ask` has to stay the same function between renders, because a new one asks again. */
export function useAnswer<Answer>(ask: Question<Answer> | undefined): Answered<Answer> {
  const answered = useMemo(() => (ask === undefined ? NOT_ASKED : askOnce(ask)), [ask]);
  return useStore<Answered<Answer>>(answered);
}
