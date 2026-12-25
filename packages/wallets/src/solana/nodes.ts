import { NotSentError, messageOf } from '../errors.ts';
import { postJson, type RpcNode, type RpcNodeList } from '../rpc-nodes.ts';

interface JsonRpcProblem {
  readonly code: number;
  readonly message: string;
  readonly data?: unknown;
}

interface JsonRpcAnswer<Result> {
  readonly result?: Result;
  readonly error?: JsonRpcProblem;
}

export class SolanaNodeError extends Error {
  override readonly name = 'SolanaNodeError';
  readonly httpStatus: number;
  readonly code: number | undefined;
  readonly data: unknown;

  constructor(httpStatus: number, problem?: JsonRpcProblem) {
    super(
      problem === undefined
        ? `Solana RPC HTTP ${String(httpStatus)}`
        : `Solana RPC ${String(problem.code)}: ${problem.message}`,
    );
    this.httpStatus = httpStatus;
    this.code = problem?.code;
    this.data = problem?.data;
  }
}

export async function askSolanaNode<Result>(
  node: RpcNode,
  method: string,
  params: readonly unknown[],
): Promise<Result> {
  const response = await postJson(node, { jsonrpc: '2.0', id: 1, method, params });
  if (!response.ok) throw new SolanaNodeError(response.status);
  const { result, error } = (await response.json()) as JsonRpcAnswer<Result>;
  if (error !== undefined) throw new SolanaNodeError(response.status, error);
  if (result === undefined) throw new Error('Solana RPC response missing result');
  return result;
}

export interface RecentBlockhash {
  readonly blockhash: string;
  readonly lastValidBlockHeight: number;
  /** The same nodes, led by the one that gave the blockhash: it surely knows it. */
  readonly nodes: RpcNodeList;
}

export async function fetchRecentBlockhash(nodes: RpcNodeList): Promise<RecentBlockhash> {
  const answers = nodes.map(async (node): Promise<RecentBlockhash> => {
    const { value } = await askSolanaNode<{ readonly value: Omit<RecentBlockhash, 'nodes'> }>(
      node,
      'getLatestBlockhash',
      [{ commitment: 'confirmed' }],
    );
    return { ...value, nodes: [node, ...nodes.filter((other) => other !== node)] };
  });
  try {
    return await Promise.any(answers);
  } catch (error: unknown) {
    const [cause] = (error as AggregateError).errors as readonly unknown[];
    throw new NotSentError('no-node', messageOf(cause), { cause });
  }
}
