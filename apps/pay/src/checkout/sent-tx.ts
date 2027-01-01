import type { Network } from '@zkpay/registry';
import { useEffect, useRef, useState } from 'react';
import { PAY_REGISTRY } from '../registry.ts';
import { askNode, newestConfirmedBlock, postJson, type SolanaStatuses } from '../tx-readers.ts';
import type { SentTransfer } from './WalletPay.tsx';
import { repeatWhileVisible } from './while-visible.ts';

export interface SentPayment extends SentTransfer {
  readonly receivedBefore: bigint;
  /** 1 for the first payment that went out from this page. */
  readonly nth: number;
}

export type SentTxState =
  | { readonly kind: 'pending' | 'included' }
  | { readonly kind: 'failed'; readonly isContractBusy: boolean };

const POLL_MS = 2_000;
const PENDING: SentTxState = { kind: 'pending' };
const INCLUDED: SentTxState = { kind: 'included' };
const FAILED: SentTxState = { kind: 'failed', isContractBusy: false };
const SUI_CONTRACT_BUSY = 'EXECUTION_CANCELED_DUE_TO_CONSENSUS_OBJECT_CONGESTION';

interface TxQuestion {
  /** Missing on an EVM network that the registry doesn't list. */
  readonly network: Network | undefined;
  readonly hash: string;
  readonly fetchFn: typeof fetch;
}

/** `undefined` when the source gives no answer. */
type ReadState = (url: string, question: TxQuestion) => Promise<SentTxState | undefined>;

interface EvmReceipt {
  readonly status?: string;
  readonly blockNumber: string;
}

const readEvmState: ReadState = async (url, { network, hash, fetchFn }) => {
  const receipt = await askNode<EvmReceipt>(url, 'eth_getTransactionReceipt', [hash], fetchFn);
  if (receipt === null) return PENDING;
  if (receipt?.status === '0x1') return INCLUDED;
  if (receipt?.status !== '0x0') return undefined;
  const newestConfirmed = network && (await newestConfirmedBlock(url, { network, nodes: [], fetchFn }));
  return newestConfirmed !== undefined && Number(receipt.blockNumber) <= newestConfirmed ? FAILED : PENDING;
};

const readSolanaState: ReadState = async (url, { network, hash, fetchFn }) => {
  const params = [[hash], { searchTransactionHistory: true }];
  const answer = await askNode<SolanaStatuses>(url, 'getSignatureStatuses', params, fetchFn);
  if (!answer) return undefined;
  const [status] = answer.value;
  if (!status) return PENDING;
  const { err, confirmationStatus } = status;
  if (err != null) return confirmationStatus === network?.finality.value ? FAILED : PENDING;
  return confirmationStatus === 'confirmed' || confirmationStatus === 'finalized' ? INCLUDED : PENDING;
};

interface SuiEffects {
  readonly status?: string;
  readonly effectsJson?: { readonly status?: { readonly error?: { readonly kind?: string } | null } };
}

interface SuiAnswer {
  readonly data?: { readonly transaction?: { readonly effects?: SuiEffects | null } | null } | null;
  readonly errors?: readonly unknown[];
}

/** `null` when the source doesn't know the transaction. */
async function askForSuiEffects(
  url: string,
  field: keyof SuiEffects,
  { hash, fetchFn }: TxQuestion,
): Promise<SuiEffects | null | undefined> {
  const query = `query($digest: String!) { transaction(digest: $digest) { effects { ${field} } } }`;
  const answer = await postJson<SuiAnswer>(url, { query, variables: { digest: hash } }, fetchFn);
  const transaction = answer?.data?.transaction;
  if (transaction === null && answer?.errors === undefined) return null;
  return transaction?.effects ?? undefined;
}

const readSuiState: ReadState = async (url, question) => {
  const effects = await askForSuiEffects(url, 'status', question);
  if (effects === undefined) return undefined;
  if (effects?.status === 'SUCCESS') return INCLUDED;
  if (effects?.status !== 'FAILURE') return PENDING;
  const details = await askForSuiEffects(url, 'effectsJson', question);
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

/** A payer who reads that a payment failed pays again, so it has to be final, and one of several sources isn't enough. */
export async function probeSentTransaction({ caip2, hash, rpcUrls, fetchFn }: SentTransaction): Promise<SentTxState> {
  const read = READERS[caip2.split(':')[0] ?? ''];
  if (read === undefined) return PENDING;
  const network = PAY_REGISTRY.getNetwork(caip2);

  let failures = 0;
  let isContractBusy = false;
  for (const url of rpcUrls) {
    const state = await read(url, { network, hash, fetchFn }).catch(() => undefined);
    if (state === undefined) continue;
    if (state.kind === 'included') return state;
    if (state.kind === 'failed') {
      failures += 1;
      isContractBusy ||= state.isContractBusy;
      if (failures === 2 || rpcUrls.length === 1) return { kind: 'failed', isContractBusy };
    } else if (failures === 0) return state;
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
