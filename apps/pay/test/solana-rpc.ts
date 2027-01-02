import { TOKEN_PROGRAM_ID } from '@zkpay/chains/solana';
import { decodeSolanaTransaction } from '@zkpay/wallets';
import type { PipelineOptions } from '../src/pipeline.ts';
import { getRpcUrlsForNetwork } from '../src/rpc.ts';
import { SOLANA } from './payments.ts';
import { sweptLogs, toBase64 } from './solana-logs.ts';

export interface SolanaCall {
  readonly method: string;
  readonly params: readonly unknown[];
}

const MINT_LENGTH = 82;
const DECIMALS_OFFSET = 44;
const ACCOUNT = new Uint8Array(32);

const ANSWERS: Readonly<Record<string, unknown>> = {
  getMinimumBalanceForRentExemption: 890_880,
  getLatestBlockhash: { value: { blockhash: 'EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k', lastValidBlockHeight: 9_999 } },
  getEpochInfo: { absoluteSlot: 1, blockHeight: 1 },
  getSignatureStatuses: { context: { slot: 1 }, value: [{ err: null, confirmationStatus: 'confirmed' }] },
};

function mintAccount(decimals: number): object {
  const data = new Uint8Array(MINT_LENGTH).fill(decimals, DECIMALS_OFFSET, DECIMALS_OFFSET + 1);
  return { lamports: 1, owner: TOKEN_PROGRAM_ID, executable: false, data: [toBase64(data), 'base64'] };
}

/** The payout is always the last instruction of a payment, and a plain transfer has none. */
function simulate(transaction: string): object {
  const bytes = Uint8Array.from(atob(transaction), (letter) => letter.charCodeAt(0));
  const { programId = '' } = decodeSolanaTransaction(bytes).instructions.at(-1) ?? {};
  const paid = { digest: ACCOUNT, destination: ACCOUNT, merchantAmount: 995n, fee: 5n };
  return { value: { err: null, logs: sweptLogs(programId, paid), unitsConsumed: 30_000 } };
}

/** What a node says to somebody who pays from a wallet, and `undefined` for any other question. */
export function answerPayer({ method, params }: SolanaCall): unknown {
  if (method === 'getMultipleAccounts') return { value: [mintAccount(6), null, null] };
  if (method === 'simulateTransaction') return simulate(params[0] as string);
  return ANSWERS[method];
}

export function solanaNode(signature: string, others: Readonly<Record<string, unknown>> = {}): typeof fetch {
  return (_url, init) => {
    const call = JSON.parse(init?.body as string) as SolanaCall;
    const result =
      call.method === 'sendTransaction' ? signature : (others[call.method] ?? answerPayer(call) ?? { value: null });
    return Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result }));
  };
}

/** Some public nodes do this to every browser. */
export function firstNodeRefuses(others: typeof fetch): Pick<PipelineOptions, 'rpcOverrideUrls' | 'fetchFn'> {
  const refusing = 'https://refusing.example.test';
  return {
    rpcOverrideUrls: { [SOLANA]: [refusing, ...getRpcUrlsForNetwork(SOLANA)] },
    fetchFn: (url, init) =>
      url === refusing ? Promise.resolve(new Response(null, { status: 403 })) : others(url, init),
  };
}
