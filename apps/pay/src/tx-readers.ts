import type { Network } from '@zkpay/registry';
import { SUI_NATIVE_COIN_TYPE } from '@zkpay/sdk/sui';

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

export interface TxFacts {
  /** `unreadable`: the node knows the transaction, but not how it ended or whom it paid. Many drop that after a while. */
  readonly state: 'failed' | 'pending' | 'confirmed' | 'unreadable';
  readonly credits?: readonly Credit[];
  /** What the transaction can have moved without the node listing it. */
  readonly unlisted?: 'native' | 'any';
}

interface TxQuestion {
  readonly network: Network;
  readonly hash: string;
  readonly nodes: readonly string[];
  readonly payTo: string | undefined;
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

async function askInTurn<T>(
  nodes: Iterable<string>,
  method: string,
  params: readonly unknown[],
  fetchFn: typeof fetch,
): Promise<T | undefined> {
  for (const node of nodes) {
    const answer = await askNode<T>(node, method, params, fetchFn);
    if (answer !== null && answer !== undefined) return answer;
  }
  return undefined;
}

const ERC20_TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

interface EvmLog {
  readonly address: string;
  readonly topics: readonly string[];
  readonly data: string;
}

interface EvmTx {
  readonly to: string | null;
  readonly value: string;
  readonly input: string;
  readonly blockNumber: string | null;
}

interface EvmReceipt {
  readonly status: string;
  readonly blockNumber: string;
  readonly logs: readonly EvmLog[];
}

function tokenCredits(logs: readonly EvmLog[]): Credit[] {
  return logs.flatMap(({ address, topics: [event, , to], data }) => {
    const hasAmount = /^0x.*[1-9a-f]/i.test(data);
    return event === ERC20_TRANSFER_TOPIC && to !== undefined && hasAmount
      ? [{ to: `0x${to.slice(-40)}`.toLowerCase(), asset: address.toLowerCase() }]
      : [];
  });
}

/**
 * A contract leaves no log when it sends the native coin, so only the balance of the receiver shows it.
 * Undefined when that can't be read, or shrank: a forward in the same block hides what came in.
 */
async function hasReceivedNativeCoin(
  address: string,
  { blockNumber }: EvmReceipt,
  nodes: Iterable<string>,
  fetchFn: typeof fetch,
): Promise<boolean | undefined> {
  const height = Number(blockNumber);
  const [before, after] = await Promise.all(
    [height - 1, height].map((block) =>
      askInTurn<string>(nodes, 'eth_getBalance', [address, `0x${block.toString(16)}`], fetchFn),
    ),
  );
  if (before === undefined || after === undefined || BigInt(after) < BigInt(before)) return undefined;
  return BigInt(after) > BigInt(before);
}

const readEvmTx: ReadTx = async (node, { network, hash, nodes, payTo, fetchFn }) => {
  const tx = await askNode<EvmTx>(node, 'eth_getTransactionByHash', [hash], fetchFn);
  if (tx === null || tx === undefined) return tx;
  if (tx.blockNumber === null) return { state: 'pending' };

  const nodesFromHere = new Set([node, ...nodes]);
  const [receipt, newestConfirmed] = await Promise.all([
    askNode<EvmReceipt>(node, 'eth_getTransactionReceipt', [hash], fetchFn),
    askInTurn<{ readonly number: string }>(nodesFromHere, 'eth_getBlockByNumber', [network.finality.value, false], fetchFn),
  ]);
  if (receipt === null || receipt === undefined) return { state: 'unreadable' };
  if (Number(receipt.status) === 0) return { state: 'failed' };

  const isConfirmed = newestConfirmed !== undefined && Number(receipt.blockNumber) <= Number(newestConfirmed.number);
  const state = isConfirmed ? 'confirmed' : 'pending';
  const credits = tokenCredits(receipt.logs);
  const receiver = tx.to?.toLowerCase();
  const callsContract = tx.input !== '0x';
  const canPassMoneyOn = callsContract && receiver !== payTo;
  if (receiver !== undefined && BigInt(tx.value) > 0n && !canPassMoneyOn) credits.push({ to: receiver, asset: undefined });

  if (payTo === undefined || !callsContract || credits.some(({ to }) => to === payTo)) return { state, credits };
  const isPaid = await hasReceivedNativeCoin(payTo, receipt, nodesFromHere, fetchFn);
  if (isPaid === true) credits.push({ to: payTo, asset: undefined });
  return isPaid === undefined ? { state, credits, unlisted: 'native' } : { state, credits };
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
  if (tx?.meta) {
    const { err = null } = tx.meta;
    return err === null ? { state: 'confirmed', credits: solanaCredits(tx.meta, tx.transaction) } : { state: 'failed' };
  }

  if (statuses === null || statuses === undefined) return undefined;
  const [status = null] = statuses.value;
  if (status === null) return null;
  if (status.err !== null) return { state: 'failed' };
  return { state: status.confirmationStatus === commitment ? 'unreadable' : 'pending' };
};

const SUI_TX_QUERY = `query ($digest: String!) {
  transaction(digest: $digest) {
    effects {
      status
      checkpoint { sequenceNumber }
      balanceChanges(first: 50) {
        pageInfo { hasNextPage }
        nodes { owner { address } coinType { repr } amount }
      }
    }
  }
}`;

interface SuiTx {
  readonly effects: {
    readonly status: string;
    readonly checkpoint: { readonly sequenceNumber: number } | null;
    readonly balanceChanges: {
      readonly pageInfo: { readonly hasNextPage: boolean };
      readonly nodes: ReadonlyArray<{
        readonly owner: { readonly address: string } | null;
        readonly coinType: { readonly repr: string } | null;
        readonly amount: string;
      }>;
    };
  };
}

function normalizeSuiAddress(raw: string): string {
  return `0x${raw.replace(/^0x/i, '').toLowerCase().padStart(64, '0')}`;
}

function normalizeSuiCoinType(raw: string): string {
  const [address = '', ...path] = raw.split('::');
  return [normalizeSuiAddress(address), ...path].join('::');
}

const readSuiTx: ReadTx = async (node, { hash, fetchFn }) => {
  const answer = await postJson<{ readonly data?: { readonly transaction?: SuiTx | null } | null }>(
    node,
    { query: SUI_TX_QUERY, variables: { digest: hash } },
    fetchFn,
  );
  const tx = answer?.data?.transaction;
  if (tx === null || tx === undefined) return tx;

  const { status, checkpoint, balanceChanges } = tx.effects;
  if (status === 'FAILURE') return { state: 'failed' };
  const credits = balanceChanges.nodes.flatMap(({ owner, coinType, amount }) =>
    BigInt(amount) > 0n && owner !== null && coinType !== null
      ? [{ to: normalizeSuiAddress(owner.address), asset: normalizeAsset('sui', coinType.repr) }]
      : [],
  );
  return {
    state: checkpoint === null ? 'pending' : 'confirmed',
    credits,
    ...(balanceChanges.pageInfo.hasNextPage ? { unlisted: 'any' } : {}),
  };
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

export async function readTx(family: TxLookupFamily, question: TxQuestion): Promise<NodeAnswer<TxFacts>> {
  let best: NodeAnswer<TxFacts>;
  for (const node of question.nodes) {
    const facts = await READERS[family](node, question).catch(() => undefined);
    if (facts && facts.state !== 'unreadable') return facts;
    if (facts !== undefined && best?.state !== 'unreadable') best = facts;
  }
  return best;
}
