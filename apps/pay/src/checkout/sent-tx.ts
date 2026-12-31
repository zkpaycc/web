import { useEffect, useRef, useState } from 'react';
import { repeatWhileVisible } from './while-visible.ts';

export type SentTxState =
  | { readonly kind: 'pending' }
  | { readonly kind: 'included'; readonly blockNumber?: string }
  | { readonly kind: 'failed'; readonly isContractBusy: boolean };

const POLL_MS = 2_000;
const PENDING_STATE: SentTxState = { kind: 'pending' };
const SUI_CONTRACT_BUSY = 'EXECUTION_CANCELED_DUE_TO_CONSENSUS_OBJECT_CONGESTION';

interface ProbeOptions {
  readonly caip2: string;
  readonly hash: string;
  readonly rpcUrls: readonly string[];
  readonly fetchFn: typeof fetch;
  readonly signal: AbortSignal;
}

async function probeEvmReceipt({ hash, rpcUrls, fetchFn, signal }: ProbeOptions): Promise<SentTxState> {
  for (const url of rpcUrls) {
    try {
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getTransactionReceipt', params: [hash] }),
        signal,
      });
      if (!res.ok) continue;
      const body = (await res.json()) as {
        readonly result?: { readonly status?: string | null; readonly blockNumber?: string | null } | null;
      };
      const receipt = body.result;
      if (receipt === null) return PENDING_STATE;
      if (receipt?.status === '0x0') return { kind: 'failed', isContractBusy: false };
      if (receipt?.status === '0x1') {
        const blockNumber =
          typeof receipt.blockNumber === 'string' && receipt.blockNumber.startsWith('0x')
            ? BigInt(receipt.blockNumber).toString(10)
            : undefined;
        return blockNumber === undefined ? { kind: 'included' } : { kind: 'included', blockNumber };
      }
    } catch {
      if (signal.aborted) return PENDING_STATE;
    }
  }
  return PENDING_STATE;
}

async function probeSolanaSignature({ hash, rpcUrls, fetchFn, signal }: ProbeOptions): Promise<SentTxState> {
  for (const url of rpcUrls) {
    try {
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getSignatureStatuses',
          params: [[hash], { searchTransactionHistory: true }],
        }),
        signal,
      });
      if (!res.ok) continue;
      const body = (await res.json()) as {
        readonly result?: {
          readonly value?: readonly ({ readonly err?: unknown; readonly confirmationStatus?: string | null } | null)[];
        };
      };
      const entry = body.result?.value?.[0];
      if (entry == null) return PENDING_STATE;
      if (entry.err != null) return { kind: 'failed', isContractBusy: false };
      if (entry.confirmationStatus === 'confirmed' || entry.confirmationStatus === 'finalized') {
        return { kind: 'included' };
      }
    } catch {
      if (signal.aborted) return PENDING_STATE;
    }
  }
  return PENDING_STATE;
}

async function probeSuiDigest({ hash, rpcUrls, fetchFn, signal }: ProbeOptions): Promise<SentTxState> {
  const query = 'query($digest: String!) { transaction(digest: $digest) { effects { status effectsJson } } }';
  for (const url of rpcUrls) {
    try {
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables: { digest: hash } }),
        signal,
      });
      if (!res.ok) continue;
      const body = (await res.json()) as {
        readonly errors?: readonly unknown[];
        readonly data?: {
          readonly transaction?: {
            readonly effects?: {
              readonly status?: string;
              readonly effectsJson?: { readonly status?: { readonly error?: { readonly kind?: string } | null } };
            } | null;
          } | null;
        };
      };
      if (body.errors !== undefined && body.errors.length > 0) continue;
      const effects = body.data?.transaction?.effects;
      if (effects?.status === 'SUCCESS') return { kind: 'included' };
      if (effects?.status === 'FAILURE') {
        return { kind: 'failed', isContractBusy: effects.effectsJson?.status?.error?.kind === SUI_CONTRACT_BUSY };
      }
    } catch {
      if (signal.aborted) return PENDING_STATE;
    }
  }
  return PENDING_STATE;
}

export function probeSentTransaction(options: ProbeOptions): Promise<SentTxState> {
  if (options.rpcUrls.length === 0) return Promise.resolve(PENDING_STATE);
  if (options.caip2.startsWith('eip155:')) return probeEvmReceipt(options);
  if (options.caip2.startsWith('solana:')) return probeSolanaSignature(options);
  if (options.caip2.startsWith('sui:')) return probeSuiDigest(options);
  return Promise.resolve(PENDING_STATE);
}

export interface UseSentTransactionOptions {
  readonly caip2: string;
  readonly hash: string | undefined;
  readonly rpcUrls: readonly string[];
  readonly fetchFn: typeof fetch;
  readonly onIncluded?: (() => void) | undefined;
}

export function useSentTransaction({
  caip2,
  hash,
  rpcUrls,
  fetchFn,
  onIncluded,
}: UseSentTransactionOptions): SentTxState {
  const [state, setState] = useState<SentTxState>(PENDING_STATE);
  const includedHashRef = useRef<string | undefined>(undefined);
  const onIncludedRef = useRef(onIncluded);
  onIncludedRef.current = onIncluded;

  const rpcKey = rpcUrls.join('\n');

  useEffect(() => {
    setState(PENDING_STATE);
    if (hash === undefined || rpcKey === '') return undefined;
    const urls = rpcKey.split('\n');
    const controller = new AbortController();
    const isAborted = (): boolean => controller.signal.aborted;

    const check = async (): Promise<void> => {
      if (isAborted()) return;
      const next = await probeSentTransaction({ caip2, hash, rpcUrls: urls, fetchFn, signal: controller.signal });
      if (isAborted() || next.kind === 'pending') return;
      controller.abort();
      stopPoll();
      setState(next);
      if (next.kind === 'included' && includedHashRef.current !== hash) {
        includedHashRef.current = hash;
        onIncludedRef.current?.();
      }
    };

    const stopPoll = repeatWhileVisible(() => void check(), POLL_MS);
    void check();

    return () => {
      controller.abort();
      stopPoll();
    };
  }, [caip2, hash, rpcKey, fetchFn]);

  return hash === undefined ? PENDING_STATE : state;
}
