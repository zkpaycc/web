import type { Network } from '@zkpay/registry';
import { decodeBase58 } from '@zkpay/wallets';
import { PAY_REGISTRY, transactionUrl } from './registry.ts';
import { getRpcUrlsForNetwork, type RpcOverrides } from './rpc.ts';
import { fetchJson, readTx, type NodeAnswer, type TxFacts, type TxLookupFamily } from './tx-readers.ts';
import {
  UNRECOGNISED_HASH,
  hashOfAnotherFamily,
  judge,
  judgeFruitlessSearch,
  type TxLookupExpectedContext,
  type Verdict,
} from './tx-verdict.ts';

export interface TxLookupApiEnrichment {
  readonly paymentRef: string;
  readonly status: string;
}

export interface TxLookupResult extends Verdict {
  readonly txHash: string;
  readonly foundNetworkCaip2?: string;
  readonly explorerTxUrl?: string;
  readonly apiEnrichment?: TxLookupApiEnrichment;
}

export interface TxLookupOptions {
  readonly expected?: TxLookupExpectedContext;
  /** The only payment to show of those that zkpay knows in the transaction. Any, when undefined. */
  readonly paymentRef?: string;
  readonly apiBaseUrl?: string | null;
  readonly rpcOverrideUrls?: RpcOverrides | undefined;
  readonly fetchFn?: typeof fetch;
}

const EVM_TX_RE = /^0x[0-9a-fA-F]{64}$/;
/** 32 bytes take at most 44 characters in base58, and 64 bytes at most 88. */
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,88}$/;

export function classifyTxHash(raw: string): TxLookupFamily | null {
  const trimmed = raw.trim();
  if (EVM_TX_RE.test(trimmed)) return 'eip155';
  if (!BASE58_RE.test(trimmed)) return null;
  const { length } = decodeBase58(trimmed);
  if (length === 64) return 'solana';
  return length === 32 ? 'sui' : null;
}

interface Sighting {
  readonly network: Network;
  readonly facts: TxFacts;
}

async function firstToKnow(
  networks: readonly Network[],
  read: (network: Network) => Promise<NodeAnswer<TxFacts>>,
): Promise<Sighting | undefined> {
  const sightings = networks.map(async (network) => {
    const facts = await read(network);
    if (!facts) throw new Error(`Not found on ${network.name}`);
    return { network, facts };
  });
  return Promise.any(sightings).catch(() => undefined);
}

async function askZkpay(
  apiBaseUrl: string,
  query: { readonly network: string; readonly tx_hash: string },
  paymentRef: string | undefined,
  fetchFn: typeof fetch,
): Promise<TxLookupApiEnrichment | undefined> {
  const answer = await fetchJson<{
    readonly data?: ReadonlyArray<{ readonly payment: { readonly ref: string; readonly status: string } | null }>;
  }>(`${apiBaseUrl.replace(/\/+$/, '')}/v2/transfers?${new URLSearchParams(query).toString()}`, fetchFn);
  const payments = answer?.data?.flatMap(({ payment }) => payment ?? []) ?? [];
  const payment = payments.find(({ ref }) => paymentRef === undefined || ref === paymentRef);
  return payment && { paymentRef: payment.ref, status: payment.status };
}

/** Looks a transaction up on public nodes. zkpay hears of it only when `apiBaseUrl` is set. */
export async function lookupTransaction(
  rawHash: string,
  { expected, paymentRef, apiBaseUrl, rpcOverrideUrls, fetchFn = globalThis.fetch }: TxLookupOptions = {},
): Promise<TxLookupResult> {
  const txHash = rawHash.trim();
  const family = classifyTxHash(txHash);
  if (family === null) return { txHash, ...UNRECOGNISED_HASH };
  if (expected !== undefined && family !== expected.family) return { txHash, ...hashOfAnotherFamily(family, expected) };

  const isAsked = ({ testnet }: Network): boolean => !testnet || expected === undefined || expected.testnet;
  const networks = PAY_REGISTRY.listNetworks().filter((network) => network.family === family && isAsked(network));
  const own = networks.filter(({ caip2 }) => caip2 === expected?.caip2);
  const others = networks.filter(({ caip2 }) => caip2 !== expected?.caip2);

  const answers = new Map<Network, NodeAnswer<TxFacts>>();
  const read = async (network: Network): Promise<NodeAnswer<TxFacts>> => {
    const nodes = getRpcUrlsForNetwork(network.caip2, rpcOverrideUrls);
    const facts = await readTx(family, {
      network,
      hash: txHash,
      nodes,
      fetchFn,
      ...(expected !== undefined ? { expected } : {}),
    });
    answers.set(network, facts);
    return facts;
  };
  const found = (await firstToKnow(own, read)) ?? (await firstToKnow(others, read));
  const namesOf = (answer: null | undefined): string[] =>
    [...own, ...others].filter((network) => answers.get(network) === answer).map(({ name }) => name);

  const likelyNetwork = (found?.network ?? own[0])?.caip2;
  const explorerTxUrl = likelyNetwork && transactionUrl(likelyNetwork, txHash);
  const apiEnrichment =
    apiBaseUrl && likelyNetwork !== undefined
      ? await askZkpay(apiBaseUrl, { network: likelyNetwork, tx_hash: txHash }, paymentRef, fetchFn).catch(() => undefined)
      : undefined;
  return {
    txHash,
    ...(found === undefined
      ? judgeFruitlessSearch({ unaware: namesOf(null), silent: namesOf(undefined) }, expected)
      : { ...judge(found.facts, found.network, expected), foundNetworkCaip2: found.network.caip2 }),
    ...(explorerTxUrl === undefined ? {} : { explorerTxUrl }),
    ...(apiEnrichment === undefined ? {} : { apiEnrichment }),
  };
}
