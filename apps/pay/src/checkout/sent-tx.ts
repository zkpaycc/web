import { useEffect, useRef, useState } from 'react';
import { askNode, postJson, type SolanaStatuses } from '../tx-readers.ts';
import { repeatWhileVisible } from './while-visible.ts';

export type SentTxState =
  | { readonly kind: 'pending' | 'included' }
  | { readonly kind: 'failed'; readonly isContractBusy: boolean };

const POLL_MS = 2_000;
const PENDING: SentTxState = { kind: 'pending' };
const INCLUDED: SentTxState = { kind: 'included' };
const FAILED: SentTxState = { kind: 'failed', isContractBusy: false };
const SUI_CONTRACT_BUSY = 'EXECUTION_CANCELED_DUE_TO_CONSENSUS_OBJECT_CONGESTION';

/** `undefined` when the source gives no answer. */
type ReadState = (url: string, hash: string, fetchFn: typeof fetch) => Promise<SentTxState | undefined>;

const readEvmState: ReadState = async (url, hash, fetchFn) => {
  const receipt = await askNode<{ readonly status?: string }>(url, 'eth_getTransactionReceipt', [hash], fetchFn);
  if (receipt === undefined) return undefined;
  if (receipt?.status === '0x0') return FAILED;
  return receipt?.status === '0x1' ? INCLUDED : PENDING;
};

const readSolanaState: ReadState = async (url, hash, fetchFn) => {
  const params = [[hash], { searchTransactionHistory: true }];
  const answer = await askNode<SolanaStatuses>(url, 'getSignatureStatuses', params, fetchFn);
  if (!answer) return undefined;
  const [status] = answer.value;
  const isSettled = status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized';
  if (!isSettled) return PENDING;
  return status.err === null ? INCLUDED : FAILED;
};

interface SuiEffects {
  readonly status?: string;
  readonly effectsJson?: { readonly status?: { readonly error?: { readonly kind?: string } | null } };
}

interface SuiAnswer {
  readonly data?: { readonly transaction?: { readonly effects?: SuiEffects | null } | null } | null;
}

async function askForSuiEffects(
  url: string,
  hash: string,
  field: keyof SuiEffects,
  fetchFn: typeof fetch,
): Promise<SuiEffects | null | undefined> {
  const query = `query($digest: String!) { transaction(digest: $digest) { effects { ${field} } } }`;
  const answer = await postJson<SuiAnswer>(url, { query, variables: { digest: hash } }, fetchFn);
  if (!answer?.data) return undefined;
  return answer.data.transaction?.effects ?? null;
}

const readSuiState: ReadState = async (url, hash, fetchFn) => {
  const effects = await askForSuiEffects(url, hash, 'status', fetchFn);
  if (effects === undefined) return undefined;
  if (effects?.status === 'SUCCESS') return INCLUDED;
  if (effects?.status !== 'FAILURE') return PENDING;
  const details = await askForSuiEffects(url, hash, 'effectsJson', fetchFn);
  return { kind: 'failed', isContractBusy: details?.effectsJson?.status?.error?.kind === SUI_CONTRACT_BUSY };
};

const READERS: Readonly<Record<string, ReadState>> = {
  eip155: readEvmState,
  solana: readSolanaState,
  sui: readSuiState,
};

interface SentTransaction {
  readonly caip2: string;
  readonly hash: string;
  readonly rpcUrls: readonly string[];
  readonly fetchFn: typeof fetch;
}

/** A payer who reads that a payment failed pays again, so one of several sources isn't enough for that. */
export async function probeSentTransaction({ caip2, hash, rpcUrls, fetchFn }: SentTransaction): Promise<SentTxState> {
  const read = READERS[caip2.split(':')[0] ?? ''];
  let hasFailed = false;
  for (const url of rpcUrls) {
    const state = await read?.(url, hash, fetchFn);
    if (state === undefined) continue;
    if (state.kind !== 'failed' || hasFailed || rpcUrls.length === 1) return state;
    hasFailed = true;
  }
  return PENDING;
}

interface UseSentTransactionOptions extends Omit<SentTransaction, 'hash'> {
  readonly hash: string | undefined;
  readonly onIncluded: () => void;
}

export function useSentTransaction({
  caip2,
  hash,
  rpcUrls,
  fetchFn,
  onIncluded,
}: UseSentTransactionOptions): SentTxState {
  const [state, setState] = useState(PENDING);
  const onIncludedRef = useRef(onIncluded);
  onIncludedRef.current = onIncluded;

  useEffect(() => {
    setState(PENDING);
    if (hash === undefined) return undefined;
    let isWanted = true;
    let isAsking = false;

    const check = async (): Promise<void> => {
      if (isAsking) return;
      isAsking = true;
      const next = await probeSentTransaction({ caip2, hash, rpcUrls, fetchFn });
      isAsking = false;
      if (!isWanted || next.kind === 'pending') return;
      stop();
      setState(next);
      if (next.kind === 'included') onIncludedRef.current();
    };
    const stopPolling = repeatWhileVisible(() => void check(), POLL_MS);
    const stop = (): void => {
      isWanted = false;
      stopPolling();
    };
    void check();
    return stop;
  }, [caip2, hash, rpcUrls, fetchFn]);

  return hash === undefined ? PENDING : state;
}
