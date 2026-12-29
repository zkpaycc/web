import { NotSentError, fieldOf, messageOf } from '../errors.ts';
import { nodesOf, type RpcNode, type RpcNodeList, type RpcNodes } from '../rpc-nodes.ts';
import { SolanaNodeError, askSolanaNode } from './nodes.ts';

const LOOK_AGAIN_AFTER_MS = 2_000;
const MOST_SILENT_LOOKS = 60;
/**
 * For so long after the last valid block, "not found" is proof: nodes remember 300 blocks and a transaction is valid for
 * 150, less a margin of 50.
 */
const RELIABLE_FOR_BLOCKS = 100;

const NODE_IS_BEHIND = -32005;
const SIMULATION_FAILED = -32002;
const SIGNATURE_IS_WRONG = -32003;
const PARAMS_ARE_INVALID = -32602;
const HTTP_REQUEST_TIMEOUT = 408;
const HTTP_TOO_MANY_REQUESTS = 429;

export interface SignedSolanaTransaction {
  readonly signature: string;
  /** In base64. */
  readonly transaction: string;
  readonly lastValidBlockHeight: number;
}

export async function deliverSolanaTransaction(
  signed: SignedSolanaTransaction,
  nodes: RpcNodeList,
): Promise<string> {
  if (await isSignedTooLate(signed, nodes)) throw expired();
  await sendFirst(signed, nodes);
  return followOnAll(signed, nodes);
}

/** For a transaction that may have been sent already, for example before the page was loaded again. */
export function resumeSolanaTransaction(signed: SignedSolanaTransaction, nodes: RpcNodes): Promise<string> {
  return followOnAll(signed, nodesOf(nodes));
}

function expired(): NotSentError {
  return new NotSentError('expired', "The network didn't take the transaction in time. Nothing was sent.");
}

async function isSignedTooLate(signed: SignedSolanaTransaction, nodes: RpcNodeList): Promise<boolean> {
  const lastFinal = await Promise.any(nodes.map(fetchLastFinalBlock)).catch(() => undefined);
  return lastFinal !== undefined && lastFinal.blockHeight > signed.lastValidBlockHeight;
}

function fetchLastFinalBlock(
  node: RpcNode,
): Promise<{ readonly blockHeight: number; readonly absoluteSlot: number }> {
  return askSolanaNode(node, 'getEpochInfo', [{ commitment: 'finalized' }]);
}

async function sendFirst(signed: SignedSolanaTransaction, nodes: RpcNodeList): Promise<void> {
  const problems: SolanaNodeError[] = [];
  for (const node of nodes) {
    const problem = await problemWithSending(signed, node);
    if (isVerdict(problem)) throw refusedFor(problem);
    if (!isTurnedAway(problem)) return;
    problems.push(problem);
  }
  if (!problems.some(isBusy)) throw refusedFor(problems[0]);
}

async function problemWithSending(signed: SignedSolanaTransaction, node: RpcNode): Promise<unknown> {
  try {
    await send(signed, node, { skipPreflight: false, preflightCommitment: 'confirmed' });
    return undefined;
  } catch (error: unknown) {
    return error;
  }
}

function send({ transaction }: SignedSolanaTransaction, node: RpcNode, preflight: object): Promise<unknown> {
  return askSolanaNode(node, 'sendTransaction', [
    transaction,
    { encoding: 'base64', maxRetries: 0, ...preflight },
  ]);
}

function refusedFor(problem: unknown): NotSentError {
  return new NotSentError('refused', messageOf(problem), { cause: problem });
}

/** Every other node would say the same. */
function isVerdict(problem: unknown): boolean {
  if (!(problem instanceof SolanaNodeError)) return false;
  if (problem.code !== SIMULATION_FAILED) {
    return problem.code === SIGNATURE_IS_WRONG || problem.code === PARAMS_ARE_INVALID;
  }
  const failure = fieldOf(problem.data, 'err');
  return failure !== undefined && failure !== 'AlreadyProcessed' && failure !== 'BlockhashNotFound';
}

/** The node has surely not passed the transaction on. */
function isTurnedAway(problem: unknown): problem is SolanaNodeError {
  return problem instanceof SolanaNodeError && (isBusy(problem) || isClosed(problem));
}

function isBusy({ httpStatus, code }: SolanaNodeError): boolean {
  return httpStatus === HTTP_TOO_MANY_REQUESTS || code === NODE_IS_BEHIND;
}

function isClosed({ httpStatus }: SolanaNodeError): boolean {
  return httpStatus >= 400 && httpStatus < 500 && httpStatus !== HTTP_REQUEST_TIMEOUT;
}

async function followOnAll(signed: SignedSolanaTransaction, nodes: RpcNodeList): Promise<string> {
  const controller = new AbortController();
  const ends = nodes.map((node) => follow(signed, { ...node, stop: controller.signal }));
  const end = await Promise.any(ends).catch(
    (cause: unknown) =>
      new Error(`No node can tell whether the transaction ${signed.signature} has arrived`, { cause }),
  );
  controller.abort();
  if (typeof end === 'string') return end;
  throw end;
}

async function follow(signed: SignedSolanaTransaction, node: RpcNode): Promise<string | NotSentError> {
  let silentLooks = 0;
  while (silentLooks < MOST_SILENT_LOOKS) {
    const sighting = await look(signed, node).catch(() => 'no answer' as const);
    if (sighting === 'arrived') return signed.signature;
    if (sighting instanceof NotSentError) return sighting;
    if (sighting === 'too long ago') break;
    silentLooks = sighting === 'no answer' ? silentLooks + 1 : 0;
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_AFTER_MS));
    node.stop?.throwIfAborted();
    send(signed, node, { skipPreflight: true }).catch(() => undefined);
  }
  throw new Error(`${node.rpcUrl} can not tell how the transaction has ended`);
}

interface SignatureStatuses {
  readonly context: { readonly slot: number };
  readonly value: readonly (SignatureStatus | null)[];
}

interface SignatureStatus {
  readonly confirmationStatus: 'processed' | 'confirmed' | 'finalized';
  readonly err: unknown;
}

type Sighting = 'arrived' | 'on its way' | 'too long ago' | NotSentError;

async function look(signed: SignedSolanaTransaction, node: RpcNode): Promise<Sighting> {
  const [{ blockHeight, absoluteSlot }, { context, value }] = await Promise.all([
    fetchLastFinalBlock(node),
    askSolanaNode<SignatureStatuses>(node, 'getSignatureStatuses', [
      [signed.signature],
      { searchTransactionHistory: true },
    ]),
  ]);
  const [status] = value;
  if (status) return sightingOf(status);
  const isOver = status === null && blockHeight > signed.lastValidBlockHeight && context.slot >= absoluteSlot;
  if (!isOver) return 'on its way';
  return blockHeight > signed.lastValidBlockHeight + RELIABLE_FOR_BLOCKS ? 'too long ago' : expired();
}

function sightingOf({ confirmationStatus, err }: SignatureStatus): Sighting {
  if (confirmationStatus !== 'confirmed' && confirmationStatus !== 'finalized') return 'on its way';
  if (!err) return 'arrived';
  return new NotSentError('failed', 'The transaction failed on the network. Nothing was sent.', {
    cause: err,
  });
}
