const ANSWER_WITHIN_MS = 10_000;

export interface RpcNodes {
  readonly rpcUrl: string;
  readonly fallbackRpcUrls?: readonly string[];
  readonly fetchFn?: typeof fetch;
}

export interface RpcNode {
  readonly rpcUrl: string;
  readonly fetchFn: typeof fetch;
  readonly stop?: AbortSignal;
}

export type RpcNodeList = readonly [RpcNode, ...RpcNode[]];

export function nodesOf({ rpcUrl, fallbackRpcUrls = [], fetchFn = globalThis.fetch }: RpcNodes): RpcNodeList {
  const otherUrls = new Set(fallbackRpcUrls.filter((url) => url !== rpcUrl));
  return [{ rpcUrl, fetchFn }, ...[...otherUrls].map((url) => ({ rpcUrl: url, fetchFn }))];
}

export function postJson({ rpcUrl, fetchFn, stop }: RpcNode, body: object): Promise<Response> {
  const timeout = AbortSignal.timeout(ANSWER_WITHIN_MS);
  return fetchFn(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: stop === undefined ? timeout : AbortSignal.any([stop, timeout]),
  });
}
