import type { Network } from '@zkpay/registry';
import { PAY_REGISTRY, getRpcUrlsForNetwork, type RpcOverrides } from './rpc.ts';
import {
  fetchJson,
  normalizeAddress,
  normalizeAsset,
  readTx,
  type Credit,
  type NodeAnswer,
  type TxFacts,
  type TxLookupFamily,
} from './tx-readers.ts';

export type TxLookupStatus =
  | 'matched'
  | 'pending'
  | 'failed'
  | 'wrong_network'
  | 'wrong_asset'
  | 'wrong_address'
  | 'wrong_account'
  | 'unclear'
  | 'not_found'
  | 'rpc_error'
  | 'invalid_hash';

export interface TxLookupExpectedContext {
  readonly id: string;
  readonly family: TxLookupFamily;
  readonly caip2: string;
  readonly networkName: string;
  readonly testnet: boolean;
  readonly depositAddress: string;
  readonly depositAta?: string;
  readonly destinationAddress: string;
  readonly expectedAssetContract?: string;
  readonly expectedSymbol: string;
}

export interface TxLookupApiEnrichment {
  readonly paymentRef: string;
  readonly status: string;
}

interface Verdict {
  readonly status: TxLookupStatus;
  readonly headline: string;
  readonly explanation: string;
  readonly recoveryHint?: string;
}

export interface TxLookupResult extends Verdict {
  readonly txHash: string;
  readonly foundNetworkCaip2?: string;
  readonly explorerTxUrl?: string;
  readonly apiEnrichment?: TxLookupApiEnrichment;
}

export interface TxLookupOptions {
  readonly expected?: TxLookupExpectedContext;
  readonly apiBaseUrl?: string | null;
  readonly rpcOverrideUrls?: RpcOverrides;
  readonly fetchFn?: typeof fetch;
}

const FAMILY_NAMES: Readonly<Record<TxLookupFamily, string>> = { eip155: 'EVM', solana: 'Solana', sui: 'Sui' };
const EVM_TX_RE = /^0x[0-9a-fA-F]{64}$/;
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]+$/;

export function classifyTxHash(raw: string): TxLookupFamily | null {
  const trimmed = raw.trim();
  if (EVM_TX_RE.test(trimmed)) return 'eip155';
  if (BASE58_RE.test(trimmed) && trimmed.length >= 86 && trimmed.length <= 90) return 'solana';
  if (BASE58_RE.test(trimmed) && trimmed.length >= 43 && trimmed.length <= 44) return 'sui';
  return null;
}

function shorten(address: string): string {
  return address.length > 14 ? `${address.slice(0, 6)}...${address.slice(-4)}` : address;
}

function explorerTxUrl({ explorers: [explorer] }: Network, txHash: string): string {
  return `${explorer.base}${explorer.tx.replace('{hash}', txHash)}`;
}

function progress(state: 'pending' | 'confirmed', { name }: Network, confirmed: string): Verdict {
  return state === 'confirmed'
    ? { status: 'matched', headline: `Confirmed on ${name}`, explanation: confirmed }
    : { status: 'pending', headline: `Pending on ${name}`, explanation: `Pending on ${name}, confirming.` };
}

function wrongAddress(credits: readonly Credit[], asset: string | undefined): Verdict {
  const sent = credits.filter((credit) => credit.asset === asset);
  const receivers = new Set((sent.length > 0 ? sent : credits).map(({ to }) => to));
  const [receiver] = receivers;
  return {
    status: 'wrong_address',
    headline: 'Sent to a different address',
    explanation:
      receivers.size === 1 && receiver !== undefined
        ? `This went to ${shorten(receiver)}, not the payment address. zkpay can't move it.`
        : "None of it went to the payment address. zkpay can't move it.",
  };
}

function wrongNetwork({ name }: Network, { networkName, destinationAddress }: TxLookupExpectedContext): Verdict {
  return {
    status: 'wrong_network',
    headline: `Sent on ${name} instead of ${networkName}`,
    explanation: `We found this payment on ${name} instead of ${networkName}. It's held at the payment address and can only go to ${shorten(destinationAddress)} on ${name}. It isn't sent on automatically. Contact the seller: they can send it on themselves if they control that address on ${name}.`,
    recoveryHint:
      'Open the read-only record so the recipient can inspect balances and forward from the Recovery Forward Tool.',
  };
}

function assetName({ caip2 }: Network, family: TxLookupFamily, asset: string | undefined): string {
  const listed = PAY_REGISTRY.getSnapshot().assets.find(
    ({ network, contract }) => network === caip2 && normalizeAsset(family, contract ?? undefined) === asset,
  );
  return listed?.symbol ?? `another coin (${shorten(asset ?? '')})`;
}

function wrongAsset(network: Network, [credit]: readonly Credit[], expected: TxLookupExpectedContext): Verdict {
  const found = assetName(network, expected.family, credit?.asset);
  return {
    status: 'wrong_asset',
    headline: 'Different asset received',
    explanation: `We found ${found} instead of ${expected.expectedSymbol} on ${network.name}. It still goes only to the recipient, and they decide how to credit it.`,
    recoveryHint: 'Inspect the payment record to verify balances or share the payment ref with the seller.',
  };
}

function wrongTokenAccount({ expectedSymbol }: TxLookupExpectedContext): Verdict {
  return {
    status: 'wrong_account',
    headline: 'Sent to another token account',
    explanation: `This ${expectedSymbol} is in another token account of the payment address, and zkpay only counts the main one. It can still only go to the recipient. Contact the seller, who can collect it.`,
  };
}

function unclear({ name }: Network, expected: TxLookupExpectedContext | undefined): Verdict {
  const question = expected === undefined ? 'what it did' : `whether it paid ${shorten(expected.depositAddress)}`;
  return {
    status: 'unclear',
    headline: "We can't tell where this one went",
    explanation: `We found it on ${name}, but we can't see every transfer inside it. Open it in the block explorer to check ${question}.`,
  };
}

function judge(facts: TxFacts, network: Network, expected: TxLookupExpectedContext | undefined): Verdict {
  const { state, credits, unlisted } = facts;
  if (state === 'failed') {
    return {
      status: 'failed',
      headline: 'Transaction failed on the network',
      explanation:
        "This transaction failed on the network. Your money didn't leave your wallet, apart from the network fee.",
    };
  }
  if (state === 'unreadable') return unclear(network, expected);
  if (expected === undefined || credits === undefined) {
    return progress(state, network, `Confirmed transaction found on ${network.name}.`);
  }

  const deposit = normalizeAddress(expected.family, expected.depositAddress);
  const asset = normalizeAsset(expected.family, expected.expectedAssetContract);
  const arrived = credits.filter(
    ({ to, tokenAccount }) => to === deposit || (tokenAccount !== undefined && tokenAccount === expected.depositAta),
  );
  if (arrived.length === 0) {
    const sentTokenElsewhere = asset !== undefined && credits.some((credit) => credit.asset === asset);
    const canHidePayment = unlisted === 'any' || (unlisted === 'native' && !sentTokenElsewhere);
    return canHidePayment ? unclear(network, expected) : wrongAddress(credits, asset);
  }
  if (network.caip2 !== expected.caip2) return wrongNetwork(network, expected);
  const payments = arrived.filter((credit) => credit.asset === asset);
  if (payments.length === 0) return wrongAsset(network, arrived, expected);
  const { depositAta } = expected;
  if (depositAta !== undefined && !payments.some(({ tokenAccount }) => tokenAccount === depositAta)) {
    return wrongTokenAccount(expected);
  }
  return progress(
    state,
    network,
    `Your ${expected.expectedSymbol} transfer reached the payment address on ${network.name} and can only move to the recipient.`,
  );
}

interface Search {
  readonly found?: { readonly network: Network; readonly facts: TxFacts };
  readonly silentNetworks: readonly string[];
}

async function searchNetworks(
  networks: readonly Network[],
  read: (network: Network) => Promise<NodeAnswer<TxFacts>>,
): Promise<Search> {
  const answers = networks.map(async (network) => ({ network, facts: await read(network) }));
  const hits = answers.map(async (answer) => {
    const { network, facts } = await answer;
    if (facts === null || facts === undefined) throw new Error(`Not found on ${network.name}`);
    return { network, facts };
  });
  const found = await Promise.any(hits).catch(() => undefined);
  if (found !== undefined) return { found, silentNetworks: [] };
  const missed = await Promise.all(answers);
  return { silentNetworks: missed.filter(({ facts }) => facts === undefined).map(({ network }) => network.name) };
}

function notFound(silentNetworks: readonly string[], askedCount: number): Verdict {
  if (silentNetworks.length === 0) {
    return {
      status: 'not_found',
      headline: 'Transaction not found yet',
      explanation:
        'We checked the networks for this family and did not find that transaction hash. If your exchange has not broadcast it yet, wait a few minutes and try again.',
    };
  }
  if (silentNetworks.length === askedCount) {
    return {
      status: 'rpc_error',
      headline: "Can't reach network RPCs right now",
      explanation:
        'None of the configured public network sources answered. Try again or switch to a custom RPC source.',
    };
  }
  return {
    status: 'rpc_error',
    headline: `${new Intl.ListFormat('en').format(silentNetworks)} didn't answer`,
    explanation: 'No other network knows this transaction. Try again in a moment, or choose another network source.',
  };
}

async function askZkpay(
  apiBaseUrl: string,
  caip2: string,
  txHash: string,
  fetchFn: typeof fetch,
): Promise<TxLookupApiEnrichment | undefined> {
  const query = new URLSearchParams({ network: caip2, tx_hash: txHash });
  const answer = await fetchJson<{
    readonly data?: ReadonlyArray<{ readonly payment: { readonly ref: string; readonly status: string } | null }>;
  }>(`${apiBaseUrl.replace(/\/+$/, '')}/v2/transfers?${query.toString()}`, fetchFn);
  const payment = answer?.data?.find((transfer) => transfer.payment !== null)?.payment;
  return payment ? { paymentRef: payment.ref, status: payment.status } : undefined;
}

/** Looks a transaction up on public nodes. zkpay hears of it only when `apiBaseUrl` is set. */
export async function lookupTransaction(
  rawHash: string,
  { expected, apiBaseUrl, rpcOverrideUrls, fetchFn = globalThis.fetch }: TxLookupOptions = {},
): Promise<TxLookupResult> {
  const txHash = rawHash.trim();
  const family = classifyTxHash(txHash);
  if (family === null) {
    return {
      status: 'invalid_hash',
      txHash,
      headline: 'Not a recognised transaction hash',
      explanation:
        'Paste a valid EVM (0x + 64 hex), Solana (base58 signature), or Sui (base58 digest) transaction hash.',
    };
  }
  if (expected !== undefined && family !== expected.family) {
    return {
      status: 'wrong_network',
      txHash,
      headline: 'Sent on another kind of network',
      explanation: `This looks like a ${FAMILY_NAMES[family]} transaction, but the payment is on ${expected.networkName}. zkpay can't find or move money sent on another kind of network.`,
      recoveryHint: 'Double-check which network and wallet you sent from, or inspect the read-only record.',
    };
  }

  const read = (network: Network): Promise<NodeAnswer<TxFacts>> =>
    readTx(family, {
      network,
      hash: txHash,
      nodes: getRpcUrlsForNetwork(network.caip2, rpcOverrideUrls),
      payTo: expected === undefined ? undefined : normalizeAddress(family, expected.depositAddress),
      fetchFn,
    });
  const networks = PAY_REGISTRY.listNetworks().filter((network) => network.family === family);
  const own = networks.filter(({ caip2 }) => caip2 === expected?.caip2);
  const others = networks.filter(({ caip2 }) => caip2 !== expected?.caip2);

  let search = await searchNetworks(own, read);
  if (search.found === undefined) {
    const further = await searchNetworks(others, read);
    search = { ...further, silentNetworks: [...search.silentNetworks, ...further.silentNetworks] };
  }
  const { found, silentNetworks } = search;

  const caip2 = found?.network.caip2 ?? expected?.caip2;
  const apiEnrichment = apiBaseUrl && caip2 !== undefined ? await askZkpay(apiBaseUrl, caip2, txHash, fetchFn).catch(() => undefined) : undefined;
  return {
    txHash,
    ...(found === undefined
      ? notFound(silentNetworks, networks.length)
      : {
          ...judge(found.facts, found.network, expected),
          foundNetworkCaip2: found.network.caip2,
          explorerTxUrl: explorerTxUrl(found.network, txHash),
        }),
    ...(apiEnrichment === undefined ? {} : { apiEnrichment }),
  };
}
