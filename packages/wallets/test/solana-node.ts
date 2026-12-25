import { vi, type Mock } from 'vitest';

export interface NodeCall {
  readonly url: string;
  readonly method: string;
  readonly params: readonly unknown[];
}

/** What a node says to a method: the `result`, a `NodeProblem`, or whatever the function throws. */
export type NodeAnswers = Readonly<Record<string, (params: readonly unknown[]) => unknown>>;

export class NodeProblem {
  readonly body: object;
  readonly status: number;

  constructor(body: object, status = 200) {
    this.body = body;
    this.status = status;
  }
}

export interface SolanaTestNode {
  readonly fetchFn: Mock<typeof fetch>;
  readonly calls: readonly NodeCall[];
  readonly callsTo: (method: string) => readonly NodeCall[];
}

/** One `fetch` for all nodes. `answersOf` tells what the node at a URL says. */
export function solanaTestNodes(answersOf: (url: string) => NodeAnswers): SolanaTestNode {
  const calls: NodeCall[] = [];
  // eslint-disable-next-line @typescript-eslint/require-await -- an answer that throws has to reject the promise
  const fetchFn = vi.fn<typeof fetch>(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const { method, params } = JSON.parse(init?.body as string) as Omit<NodeCall, 'url'>;
    calls.push({ url, method, params });
    const answer = answersOf(url)[method];
    if (answer === undefined) throw new Error(`The test node does not know ${method}`);
    const result = answer(params);
    return result instanceof NodeProblem
      ? Response.json(result.body, { status: result.status })
      : Response.json({ jsonrpc: '2.0', id: 1, result });
  });
  return { fetchFn, calls, callsTo: (wanted) => calls.filter(({ method }) => method === wanted) };
}
