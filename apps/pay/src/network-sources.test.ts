import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstAnswer, openSources, type NetworkSource } from './network-sources.ts';

const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const sourceAt = (host: string): NetworkSource => ({ url: `https://${host}`, host, reader: undefined });
const SOURCES = ['a.example', 'b.example', 'c.example'].map(sourceAt);

describe('openSources', () => {
  it('has a reader for every URL, and names each one without its key', () => {
    const [first, second] = ['https://a.example/v1?key=secret', 'https://b.example'] as const;
    const options = { rpcOverrideUrls: { 'eip155:1': [first, second] }, openReader: (family: string, url: string) => [family, url] };

    expect(openSources({ caip2: 'eip155:1', family: 'eip155' }, options)).toEqual([
      { url: first, host: 'a.example', reader: ['eip155', first] },
      { url: second, host: 'b.example', reader: ['eip155', second] },
    ]);
  });

  it('is empty for a network that nobody has listed a source for', () => {
    expect(openSources({ caip2: 'eip155:137', family: 'eip155' }, {})).toEqual([]);
  });
});

describe('firstAnswer', () => {
  const asked: string[] = [];
  let questions: Map<string, PromiseWithResolvers<string>>;
  const questionTo = (host: string): PromiseWithResolvers<string> => {
    const question = questions.get(host);
    if (question === undefined) throw new Error(`Nobody has asked ${host}`);
    return question;
  };
  const ask = ({ host }: NetworkSource): Promise<string> => {
    const question = Promise.withResolvers<string>();
    questions.set(host, question);
    asked.push(host);
    return question.promise;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    asked.length = 0;
    questions = new Map();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks nobody else when the first source answers', async () => {
    const answer = firstAnswer(SOURCES, ask);
    questionTo('a.example').resolve('yes');

    expect(await answer).toEqual({ answer: 'yes', source: SOURCES[0] });
    await pass(60_000);
    expect(asked).toEqual(['a.example']);
  });

  it('asks the next source at once when one fails', async () => {
    const answer = firstAnswer(SOURCES, ask);
    questionTo('a.example').reject(new Error('down'));
    await pass(0);
    questionTo('b.example').resolve('yes');

    expect(await answer).toEqual({ answer: 'yes', source: SOURCES[1] });
    expect(asked).toEqual(['a.example', 'b.example']);
  });

  it('asks the next source as well when one stays silent for a second and a half', async () => {
    const answer = firstAnswer(SOURCES, ask);
    await pass(1_499);
    expect(asked).toEqual(['a.example']);
    await pass(1);
    expect(asked).toEqual(['a.example', 'b.example']);
    questionTo('b.example').resolve('from b');

    expect(await answer).toMatchObject({ answer: 'from b' });
  });

  it('still takes the answer of a source that was slow', async () => {
    const answer = firstAnswer(SOURCES, ask);
    await pass(3_000);
    questionTo('a.example').resolve('from a');

    expect(await answer).toEqual({ answer: 'from a', source: SOURCES[0] });
  });

  it('has no answer only after all of them have failed', async () => {
    const report = vi.fn();
    void firstAnswer(SOURCES, ask).then(report);
    await pass(3_000);
    questionTo('b.example').reject(new Error('down'));
    questionTo('c.example').reject(new Error('down'));
    await pass(60_000);
    expect(report).not.toHaveBeenCalled();

    questionTo('a.example').reject(new Error('down'));
    await pass(0);

    expect(report).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(asked).toEqual(['a.example', 'b.example', 'c.example']);
  });

  it('has no answer when there is nobody to ask', async () => {
    expect(await firstAnswer([], ask)).toBeUndefined();
  });

  it('leaves no timer behind', async () => {
    const answer = firstAnswer(SOURCES, ask);
    questionTo('a.example').resolve('yes');
    await answer;

    expect(vi.getTimerCount()).toBe(0);
  });
});
