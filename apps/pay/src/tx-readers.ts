import type { Network } from '@zkpay/registry';
import { SUI_NATIVE_COIN_TYPE, normalizeSuiAddress } from '@zkpay/sdk/sui';

export type TxLookupFamily = 'eip155' | 'solana' | 'sui';

/** What a node says: `null` when it doesn't know what it was asked for, `undefined` when it didn't answer. */
export type NodeAnswer<T> = T | null | undefined;

export interface Credit {
  readonly to: string;
  /** Where a Solana wallet keeps this token. */
  readonly tokenAccount?: string;
  /** Contract, mint or coin type. Undefined for the native coin of the network. */
  readonly asset: string | undefined;
}

/** `unknown`: it waits for a block, or the node has dropped what it did, as many do after a while. */
export type TxFacts = { readonly isConfirmed: boolean } & (
  | { readonly outcome: 'succeeded'; readonly credits: readonly Credit[] }
  | { readonly outcome: 'failed' }
  | { readonly outcome: 'unknown' }
);

interface TxQuestion {
  readonly network: Network;
  readonly hash: string;
  readonly nodes: readonly string[];
  readonly fetchFn: typeof fetch;
}

type ReadTx = (node: string, question: TxQuestion) => Promise<NodeAnswer<TxFacts>>;

const NODE_TIMEOUT_MS = 4_000;

export async function fetchJson<T>(url: string, fetchFn: typeof fetch, init: RequestInit = {}): Promise<T | undefined> {
  try {
    const res = await fetchFn(url, {
      ...init,
      headers: { accept: 'application/json', ...(init.body === undefined ? {} : { 'content-type': 'application/json' }) },
      signal: AbortSignal.timeout(NODE_TIMEOUT_MS),
    });
    return res.ok ? ((await res.json()) as T) : undefined;
  } catch {
    return undefined;
  }
}

function postJson<T>(url: string, body: unknown, fetchFn: typeof fetch): Promise<T | undefined> {
  return fetchJson<T>(url, fetchFn, { method: 'POST', body: JSON.stringify(body) });
}

async function askNode<T>(
  node: string,
  method: string,
  params: readonly unknown[],
  fetchFn: typeof fetch,
): Promise<NodeAnswer<T>> {
  const answer = await postJson<{ readonly result?: T | null; readonly error?: unknown }>(
    node,
    { jsonrpc: '2.0', id: 1, method, params },
    fetchFn,
  );
  return answer?.error === undefined ? answer?.result : undefined;
}

const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
/** Networks with EIP-7708 log every transfer of the native coin in the name of this address. */
const EIP7708_SYSTEM_ADDRESS = '0xfffffffffffffffffffffffffffffffffffffffe';

interface EvmLog {
  readonly address: string;
  readonly topics: readonly string[];
  readonly data: string;
}

interface EvmTx {
  readonly to: string | null;
  readonly value: string;
  readonly blockNumber: string | null;
}

interface EvmReceipt {
  readonly status?: string | null;
  readonly logs: readonly EvmLog[];
}

function loggedCredits(logs: readonly EvmLog[]): Credit[] {
  return logs.flatMap(({ address, topics: [event, , to], data }) => {
    const hasAmount = /^0x.*[1-9a-f]/i.test(data);
    if (event !== TRANSFER_TOPIC || to === undefined || !hasAmount) return [];
    const logger = address.toLowerCase();
    return [{ to: `0x${to.slice(-40)}`.toLowerCase(), asset: logger === EIP7708_SYSTEM_ADDRESS ? undefined : logger }];
  });
}

function nativeCredits({ to, value }: EvmTx): Credit[] {
  return to !== null && BigInt(value) > 0n ? [{ to: to.toLowerCase(), asset: undefined }] : [];
}

async function newestConfirmedBlock(node: string, { network, nodes, fetchFn }: TxQuestion): Promise<number | undefined> {
  for (const next of new Set([node, ...nodes])) {
    const block = await askNode<{ readonly number: string }>(next, 'eth_getBlockByNumber', [network.finality.value, false], fetchFn);
    if (block) return Number(block.number);
  }
  return undefined;
}

const readEvmTx: ReadTx = async (node, question) => {
  const { hash, fetchFn } = question;
  const tx = await askNode<EvmTx>(node, 'eth_getTransactionByHash', [hash], fetchFn);
  if (tx === null || tx === undefined) return tx;
  if (tx.blockNumber === null) return { outcome: 'unknown', isConfirmed: false };

  const [receipt, newestConfirmed] = await Promise.all([
    askNode<EvmReceipt>(node, 'eth_getTransactionReceipt', [hash], fetchFn),
    newestConfirmedBlock(node, question),
  ]);
  const isConfirmed = newestConfirmed !== undefined && Number(tx.blockNumber) <= newestConfirmed;
  if (receipt === null || receipt === undefined) return { outcome: 'unknown', isConfirmed };
  if (receipt.status === '0x0') return { outcome: 'failed', isConfirmed };
  return { outcome: 'succeeded', isConfirmed, credits: [...nativeCredits(tx), ...loggedCredits(receipt.logs)] };
};

interface SolanaStatuses {
  readonly value: ReadonlyArray<{ readonly err: unknown; readonly confirmationStatus: string | null } | null>;
}

interface SolanaTokenBalance {
  readonly accountIndex: number;
  readonly mint: string;
  readonly owner?: string;
  readonly uiTokenAmount: { readonly amount: string };
}

interface SolanaTxMeta {
  readonly err?: unknown;
  readonly preBalances?: readonly number[];
  readonly postBalances?: readonly number[];
  readonly preTokenBalances?: readonly SolanaTokenBalance[];
  readonly postTokenBalances?: readonly SolanaTokenBalance[];
}

interface SolanaTx {
  readonly meta: SolanaTxMeta | null;
  readonly transaction: {
    readonly message: { readonly accountKeys: ReadonlyArray<string | { readonly pubkey: string }> };
  };
}

function solanaCredits(meta: SolanaTxMeta, { message }: SolanaTx['transaction']): Credit[] {
  const accounts = message.accountKeys.map((key) => (typeof key === 'string' ? key : key.pubkey));
  const { preBalances = [], postBalances = [], preTokenBalances = [], postTokenBalances = [] } = meta;
  const heldBefore = ({ accountIndex, mint }: SolanaTokenBalance): bigint =>
    BigInt(
      preTokenBalances.find((balance) => balance.accountIndex === accountIndex && balance.mint === mint)?.uiTokenAmount
        .amount ?? 0,
    );

  const native = accounts
    .filter((_account, index) => (postBalances[index] ?? 0) > (preBalances[index] ?? 0))
    .map((to) => ({ to, asset: undefined }));
  const tokens = postTokenBalances
    .filter((balance) => BigInt(balance.uiTokenAmount.amount) > heldBefore(balance))
    .map(({ accountIndex, mint, owner }) => {
      const tokenAccount = accounts[accountIndex] ?? '';
      return { to: owner ?? tokenAccount, tokenAccount, asset: mint };
    });
  return [...tokens, ...native];
}

const readSolanaTx: ReadTx = async (node, { network, hash, fetchFn }) => {
  const commitment = network.finality.value;
  const [tx, statuses] = await Promise.all([
    askNode<SolanaTx>(
      node,
      'getTransaction',
      [hash, { commitment, encoding: 'jsonParsed', maxSupportedTransactionVersion: 1 }],
      fetchFn,
    ),
    askNode<SolanaStatuses>(node, 'getSignatureStatuses', [[hash], { searchTransactionHistory: true }], fetchFn),
  ]);
  if (tx) {
    const { meta, transaction } = tx;
    if (meta === null) return { outcome: 'unknown', isConfirmed: true };
    const { err = null } = meta;
    return err === null
      ? { outcome: 'succeeded', isConfirmed: true, credits: solanaCredits(meta, transaction) }
      : { outcome: 'failed', isConfirmed: true };
  }

  if (statuses === null || statuses === undefined) return undefined;
  const [status = null] = statuses.value;
  if (status === null) return null;
  return { outcome: status.err === null ? 'unknown' : 'failed', isConfirmed: status.confirmationStatus === commitment };
};

const SUI_TX_QUERY = `query ($digest: String!) {
  transaction(digest: $digest) {
    effects {
      status
      checkpoint { sequenceNumber }
      balanceChangesJson
    }
  }
}`;

interface SuiBalanceChange {
  readonly address: string;
  readonly coinType: string;
  readonly amount: string;
}

interface SuiAnswer {
  readonly errors?: readonly unknown[];
  readonly data?: {
    readonly transaction?: {
      readonly effects: {
        readonly status: string;
        readonly checkpoint: { readonly sequenceNumber: number } | null;
        readonly balanceChangesJson: readonly SuiBalanceChange[] | null;
      };
    } | null;
  } | null;
}

function normalizeSuiCoinType(raw: string): string {
  const [address = '', ...path] = raw.split('::');
  return [normalizeSuiAddress(address), ...path].join('::');
}

function suiCredits(changes: readonly SuiBalanceChange[]): Credit[] {
  return changes
    .filter(({ amount }) => BigInt(amount) > 0n)
    .map(({ address, coinType }) => ({ to: normalizeSuiAddress(address), asset: normalizeAsset('sui', coinType) }));
}

const readSuiTx: ReadTx = async (node, { hash, fetchFn }) => {
  const answer = await postJson<SuiAnswer>(node, { query: SUI_TX_QUERY, variables: { digest: hash } }, fetchFn);
  if (answer?.errors !== undefined) return undefined;
  const tx = answer?.data?.transaction;
  if (tx === null || tx === undefined) return tx;

  const { status, checkpoint, balanceChangesJson } = tx.effects;
  const isConfirmed = checkpoint !== null;
  if (status === 'FAILURE') return { outcome: 'failed', isConfirmed };
  if (balanceChangesJson === null) return { outcome: 'unknown', isConfirmed };
  return { outcome: 'succeeded', isConfirmed, credits: suiCredits(balanceChangesJson) };
};

export function normalizeAddress(family: TxLookupFamily, raw: string): string {
  if (family === 'eip155') return raw.toLowerCase();
  return family === 'sui' ? normalizeSuiAddress(raw) : raw;
}

export function normalizeAsset(family: TxLookupFamily, raw: string | undefined): string | undefined {
  if (raw === undefined || family === 'solana') return raw;
  if (family === 'eip155') return raw.toLowerCase();
  const coinType = normalizeSuiCoinType(raw);
  return coinType === normalizeSuiCoinType(SUI_NATIVE_COIN_TYPE) ? undefined : coinType;
}

const READERS: Readonly<Record<TxLookupFamily, ReadTx>> = {
  eip155: readEvmTx,
  solana: readSolanaTx,
  sui: readSuiTx,
};

/** Asks one node after the other until one can say what the transaction did, or that it still waits. */
export async function readTx(family: TxLookupFamily, question: TxQuestion): Promise<NodeAnswer<TxFacts>> {
  let best: NodeAnswer<TxFacts>;
  for (const node of question.nodes) {
    const facts = await READERS[family](node, question).catch(() => undefined);
    if (facts && (facts.outcome !== 'unknown' || !facts.isConfirmed)) return facts;
    if (facts || best === undefined) best = facts;
  }
  return best;
}
