import { createReaderForFamily, getRpcUrlsForNetwork, type RpcOverrides } from './rpc.ts';
import { createTimer } from './timer.ts';

const NEXT_SOURCE_AFTER_MS = 1_500;

export interface NetworkSource {
  readonly url: string;
  readonly host: string;
  readonly reader: unknown;
}

export interface SourceOptions {
  readonly rpcOverrideUrls?: RpcOverrides;
  readonly openReader?: (family: string, url: string) => unknown;
}

interface ReadableNetwork {
  readonly caip2: string;
  readonly family: string;
}

export function openSources(
  { caip2, family }: ReadableNetwork,
  { rpcOverrideUrls, openReader = createReaderForFamily }: SourceOptions,
): readonly NetworkSource[] {
  return getRpcUrlsForNetwork(caip2, rpcOverrideUrls).map((url) => ({
    url,
    host: new URL(url).host,
    reader: openReader(family, url),
  }));
}

export interface SourceAnswer<Answer> {
  readonly answer: Answer;
  readonly source: NetworkSource;
}

/**
 * Asks one source after the other, and takes the first answer. The next one is asked as soon as a source fails, and as
 * well when it stays silent for a while. Undefined after all of them have failed.
 */
export function firstAnswer<Answer>(
  sources: readonly NetworkSource[],
  ask: (source: NetworkSource) => Promise<Answer>,
): Promise<SourceAnswer<Answer> | undefined> {
  const { promise, resolve } = Promise.withResolvers<SourceAnswer<Answer> | undefined>();
  const nextTurn = createTimer();
  let notAsked = sources;
  let failures = 0;

  const finish = (result: SourceAnswer<Answer> | undefined): void => {
    notAsked = [];
    nextTurn.clear();
    resolve(result);
  };
  const askNext = (): void => {
    const [source, ...others] = notAsked;
    if (source === undefined) return;
    notAsked = others;
    nextTurn.set(NEXT_SOURCE_AFTER_MS, askNext);
    ask(source).then(
      (answer) => {
        finish({ answer, source });
      },
      () => {
        failures += 1;
        if (failures === sources.length) finish(undefined);
        else askNext();
      },
    );
  };

  if (sources.length === 0) finish(undefined);
  askNext();
  return promise;
}
