import type { Network } from '@zkpay/registry';
import { EIP7708_SYSTEM_ADDRESS, schemeConstants } from '@zkpay/sdk/evm';
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  decodeSolanaPubkeyRaw,
  deriveSolanaAta,
  deriveSolanaDepositPda,
  parseSolanaLogLines,
} from '@zkpay/sdk/solana';
import { SUI_NATIVE_COIN_TYPE, normalizeSuiAddress } from '@zkpay/sdk/sui';
import { toEventSelector, zeroAddress } from 'viem';
import { PAY_REGISTRY } from './registry.ts';
import type { TxLookupExpectedContext } from './tx-verdict.ts';

export type TxLookupFamily = 'eip155' | 'solana' | 'sui';

export type NodeAnswer<T> = T | null | undefined;

export interface Credit {
  readonly to: string;
  readonly tokenAccount?: string | undefined;
  readonly asset: string | undefined;
}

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
  readonly expected?: TxLookupExpectedContext;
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

export function postJson<T>(url: string, body: unknown, fetchFn: typeof fetch): Promise<T | undefined> {
  return fetchJson<T>(url, fetchFn, { method: 'POST', body: JSON.stringify(body) });
}

export async function askNode<T>(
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
const RECEIVED_TOPIC = toEventSelector('Received(address,address,address,uint256)').toLowerCase();
const EVM_FACTORY = schemeConstants().factory.toLowerCase();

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

function trustedEvmFactory({ network, expected }: TxQuestion): string {
  if (expected?.family === 'eip155' && expected.anchor !== undefined) {
    return expected.anchor.toLowerCase();
  }
  return PAY_REGISTRY.getSchemeDeployment(network.caip2, 'eip155/1')?.anchor.toLowerCase() ?? EVM_FACTORY;
}

function loggedCredits(logs: readonly EvmLog[], factory: string): Credit[] {
  return logs.flatMap(({ address, topics: [event, first, second, third], data }) => {
    const hasAmount = /^0x.*[1-9a-f]/i.test(data);
    if (!hasAmount) return [];
    const logger = address.toLowerCase();
    const topic = event?.toLowerCase();
    if (topic === RECEIVED_TOPIC && logger === factory && first !== undefined && third !== undefined) {
      const assetAddr = `0x${third.slice(-40)}`.toLowerCase();
      return [
        {
          to: `0x${first.slice(-40)}`.toLowerCase(),
          asset: assetAddr === zeroAddress ? undefined : assetAddr,
        },
      ];
    }
    if (topic !== TRANSFER_TOPIC || second === undefined) return [];
    return [
      {
        to: `0x${second.slice(-40)}`.toLowerCase(),
        asset: logger === EIP7708_SYSTEM_ADDRESS ? undefined : logger,
      },
    ];
  });
}

function nativeCredits({ to, value }: EvmTx): Credit[] {
  return to !== null && BigInt(value) > 0n ? [{ to: to.toLowerCase(), asset: undefined }] : [];
}

export async function newestConfirmedBlock(
  node: string,
  { network, nodes, fetchFn }: Pick<TxQuestion, 'network' | 'nodes' | 'fetchFn'>,
): Promise<number | undefined> {
  const { kind, value } = network.finality;
  if (kind === 'depth' && typeof value === 'number') {
    const depth = BigInt(value);
    for (const next of new Set([node, ...nodes])) {
      const headHex = await askNode<string>(next, 'eth_blockNumber', [], fetchFn);
      if (typeof headHex === 'string') {
        const head = BigInt(headHex);
        return head >= depth ? Number(head - depth) : -1;
      }
    }
    return undefined;
  }
  for (const next of new Set([node, ...nodes])) {
    const block = await askNode<{ readonly number: string }>(next, 'eth_getBlockByNumber', [value, false], fetchFn);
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
  if (receipt?.status === '0x0') return { outcome: 'failed', isConfirmed };
  if (receipt?.status !== '0x1') return { outcome: 'unknown', isConfirmed };
  return {
    outcome: 'succeeded',
    isConfirmed,
    credits: [...nativeCredits(tx), ...loggedCredits(receipt.logs, trustedEvmFactory(question))],
  };
};

export interface SolanaStatuses {
  readonly value: ReadonlyArray<{ readonly err: unknown; readonly confirmationStatus: string | null } | null>;
}

interface SolanaTokenBalance {
  readonly accountIndex: number;
  readonly mint: string;
  readonly owner: string;
  readonly uiTokenAmount: { readonly amount: string };
}

interface SolanaTxMeta {
  readonly err?: unknown;
  readonly logMessages?: readonly string[] | null;
  readonly preBalances?: readonly number[];
  readonly postBalances?: readonly number[];
  readonly preTokenBalances?: readonly SolanaTokenBalance[];
  readonly postTokenBalances?: readonly SolanaTokenBalance[];
}

interface SolanaTx {
  readonly meta: SolanaTxMeta | null;
  readonly transaction: {
    readonly message: { readonly accountKeys: ReadonlyArray<{ readonly pubkey: string }> };
  };
}

function hexDigestBytes(digestHex: string): Uint8Array {
  const raw = digestHex.startsWith('0x') ? digestHex.slice(2) : digestHex;
  const bytes = new Uint8Array(raw.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(raw.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function trustedSolanaProgram({ network, expected }: TxQuestion): string | undefined {
  if (expected?.family === 'solana' && expected.anchor !== undefined) return expected.anchor;
  return PAY_REGISTRY.getSchemeDeployment(network.caip2, 'solana/1')?.anchor;
}

function solanaCredits(
  meta: SolanaTxMeta,
  { message }: SolanaTx['transaction'],
  programId: string | undefined,
  expectedDepositAta: string | undefined,
): Credit[] {
  const accounts = message.accountKeys.map(({ pubkey }) => pubkey);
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
    .map(({ accountIndex, mint, owner }) => ({ to: owner, tokenAccount: accounts[accountIndex], asset: mint }));

  const swept: Credit[] = [];
  const logLines = meta.logMessages ?? [];
  if (programId !== undefined && logLines.length > 0) {
    const programBytes = decodeSolanaPubkeyRaw(programId);
    const tokenProgramsPresent = [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].filter((id) => accounts.includes(id));
    for (const entry of parseSolanaLogLines(logLines, programId)) {
      if (entry.kind !== 'swept') continue;
      try {
        const deposit = deriveSolanaDepositPda(
          programBytes,
          decodeSolanaPubkeyRaw(entry.destination),
          hexDigestBytes(entry.digestHex),
        ).address;
        if (entry.isNative) {
          swept.push({ to: deposit, asset: undefined });
          continue;
        }
        const depositBytes = decodeSolanaPubkeyRaw(deposit);
        const mintBytes = decodeSolanaPubkeyRaw(entry.mint);
        const candidates = (tokenProgramsPresent.length > 0 ? tokenProgramsPresent : [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]).map(
          (tp) => deriveSolanaAta(depositBytes, decodeSolanaPubkeyRaw(tp), mintBytes).address,
        );
        const preferred =
          expectedDepositAta !== undefined && candidates.includes(expectedDepositAta)
            ? [expectedDepositAta]
            : candidates;
        for (const tokenAccount of preferred) {
          swept.push({ to: deposit, tokenAccount, asset: entry.mint });
        }
      } catch {
        continue;
      }
    }
  }
  return [...tokens, ...native, ...swept];
}

const readSolanaTx: ReadTx = async (node, question) => {
  const { network, hash, fetchFn, expected } = question;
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
      ? {
          outcome: 'succeeded',
          isConfirmed: true,
          credits: solanaCredits(
            meta,
            transaction,
            trustedSolanaProgram(question),
            expected?.family === 'solana' ? expected.depositAta : undefined,
          ),
        }
      : { outcome: 'failed', isConfirmed: true };
  }

  if (statuses === null || statuses === undefined) return undefined;
  const [status = null] = statuses.value;
  if (status === null) return null;
  return { outcome: status.err === null ? 'unknown' : 'failed', isConfirmed: status.confirmationStatus === commitment };
};

const MAX_OBJECT_CHANGE_PAGES = 25;
const SUI_OBJECT_CHANGE_NODES = `pageInfo { hasNextPage endCursor }
        nodes {
          inputState {
            owner {
              __typename
              ... on ConsensusAddressOwner { address { address } }
            }
            asMoveObject { contents { type { repr } bcs } }
          }
          outputState {
            owner {
              __typename
              ... on ConsensusAddressOwner { address { address } }
            }
            asMoveObject { contents { type { repr } bcs } }
          }
        }`;

const SUI_TX_QUERY = `query ($digest: String!) {
  transaction(digest: $digest) {
    effects {
      status
      checkpoint { sequenceNumber }
      balanceChangesJson
      objectChanges(first: 50) {
        ${SUI_OBJECT_CHANGE_NODES}
      }
      events(first: 50) {
        nodes {
          contents {
            type { repr }
            bcs
          }
        }
      }
    }
  }
}`;

const SUI_OBJECT_CHANGES_PAGE_QUERY = `query ($digest: String!, $after: String!) {
  transaction(digest: $digest) {
    effects {
      objectChanges(first: 50, after: $after) {
        ${SUI_OBJECT_CHANGE_NODES}
      }
    }
  }
}`;

interface SuiBalanceChange {
  readonly address: string;
  readonly coinType: string;
  readonly amount: string;
}

interface SuiEventNode {
  readonly contents?: {
    readonly type?: { readonly repr: string } | null;
    readonly bcs?: string | null;
  } | null;
}

interface SuiObjectState {
  readonly owner?: {
    readonly __typename: string;
    readonly address?: { readonly address?: string | null } | null;
  } | null;
  readonly asMoveObject?: {
    readonly contents?: {
      readonly type?: { readonly repr?: string | null } | null;
      readonly bcs?: string | null;
    } | null;
  } | null;
}

interface SuiObjectChangeNode {
  readonly inputState?: SuiObjectState | null;
  readonly outputState?: SuiObjectState | null;
}

interface SuiObjectChangesConnection {
  readonly pageInfo: { readonly hasNextPage: boolean; readonly endCursor: string | null };
  readonly nodes: readonly SuiObjectChangeNode[];
}

interface SuiAnswer {
  readonly errors?: readonly unknown[];
  readonly data?: {
    readonly transaction?: {
      readonly effects: {
        readonly status: string;
        readonly checkpoint: { readonly sequenceNumber: number } | null;
        readonly balanceChangesJson: readonly SuiBalanceChange[] | null;
        readonly objectChanges?: SuiObjectChangesConnection | null;
        readonly events?: { readonly nodes?: readonly SuiEventNode[] } | null;
      };
    } | null;
  } | null;
}

interface SuiObjectChangesPageAnswer {
  readonly errors?: readonly unknown[];
  readonly data?: {
    readonly transaction?: {
      readonly effects?: {
        readonly objectChanges?: SuiObjectChangesConnection | null;
      } | null;
    } | null;
  } | null;
}

const SUI_COIN_TYPE = `${normalizeSuiAddress('0x2')}::coin::Coin`;
const COIN_GENERIC = /^([^<]+)<(.+)>$/;

function normalizeSuiCoinType(raw: string): string {
  const compact = raw.trim().replace(/\s*([<>,])\s*/g, '$1');
  return compact.replace(
    /(^|[<,])(?:0x)?([0-9a-fA-F]{1,64})(?=::)/g,
    (_match, separator: string, hex: string) => `${separator}${normalizeSuiAddress(`0x${hex}`)}`,
  );
}

function extractCoinType(objectType: string | undefined): string | undefined {
  if (objectType === undefined) return undefined;
  const match = COIN_GENERIC.exec(objectType.trim());
  const outer = match?.[1];
  const inner = match?.[2];
  if (outer === undefined || inner === undefined) return undefined;
  if (normalizeSuiCoinType(outer) !== SUI_COIN_TYPE) return undefined;
  return normalizeSuiCoinType(inner);
}

function decodeCoinBalanceBcs(bcs: string): bigint | undefined {
  try {
    const binary = atob(bcs);
    if (binary.length !== 40) return undefined;
    const bytes = new Uint8Array(40);
    for (let i = 0; i < 40; i += 1) bytes[i] = binary.charCodeAt(i);
    return new DataView(bytes.buffer).getBigUint64(32, true);
  } catch {
    return undefined;
  }
}

function partyKey(address: string, coinType: string): string {
  return `${normalizeSuiAddress(address)}|${normalizeSuiCoinType(coinType)}`;
}

function recordPartyState(
  deltas: Map<string, bigint>,
  state: SuiObjectState | null | undefined,
  sign: 1n | -1n,
): boolean {
  if (state?.owner?.__typename !== 'ConsensusAddressOwner') return true;
  const ownerAddress = state.owner.address?.address;
  if (typeof ownerAddress !== 'string') return false;
  const contents = state.asMoveObject?.contents;
  const repr = contents?.type?.repr;
  if (typeof repr !== 'string') return false;
  const coinType = extractCoinType(repr);
  if (coinType === undefined) return true;
  if (typeof contents?.bcs !== 'string') return false;
  const balance = decodeCoinBalanceBcs(contents.bcs);
  if (balance === undefined) return false;
  const key = partyKey(ownerAddress, coinType);
  deltas.set(key, (deltas.get(key) ?? 0n) + sign * balance);
  return true;
}

function suiPartyCoinDeltas(nodes: readonly SuiObjectChangeNode[]): Map<string, bigint> | undefined {
  const deltas = new Map<string, bigint>();
  for (const node of nodes) {
    if (!recordPartyState(deltas, node.inputState, -1n)) return undefined;
    if (!recordPartyState(deltas, node.outputState, 1n)) return undefined;
  }
  return deltas;
}

async function readAllSuiObjectChanges(
  node: string,
  hash: string,
  firstPage: SuiObjectChangesConnection | null | undefined,
  fetchFn: typeof fetch,
): Promise<readonly SuiObjectChangeNode[] | undefined> {
  if (firstPage === null || firstPage === undefined) return undefined;
  const nodes = [...firstPage.nodes];
  let { pageInfo } = firstPage;
  for (let page = 1; pageInfo.hasNextPage; page += 1) {
    if (page >= MAX_OBJECT_CHANGE_PAGES || !pageInfo.endCursor) return undefined;
    const answer = await postJson<SuiObjectChangesPageAnswer>(
      node,
      { query: SUI_OBJECT_CHANGES_PAGE_QUERY, variables: { digest: hash, after: pageInfo.endCursor } },
      fetchFn,
    );
    if (answer?.errors !== undefined) return undefined;
    const nextPage = answer?.data?.transaction?.effects?.objectChanges;
    if (nextPage === null || nextPage === undefined) return undefined;
    nodes.push(...nextPage.nodes);
    pageInfo = nextPage.pageInfo;
  }
  return nodes;
}

function trustedSuiPackageId({ network, expected }: TxQuestion): string | undefined {
  if (expected?.family === 'sui' && expected.suiPackageId !== undefined) return expected.suiPackageId;
  return PAY_REGISTRY.getSchemeDeployment(network.caip2, 'sui/1')?.packageId;
}

function suiCredits(changes: readonly SuiBalanceChange[], partyDeltas: ReadonlyMap<string, bigint>): Credit[] {
  const remaining = new Map(partyDeltas);
  const credits: Credit[] = [];
  for (const { address, coinType, amount } of changes) {
    const key = partyKey(address, coinType);
    const partyDelta = remaining.get(key) ?? 0n;
    remaining.delete(key);
    if (BigInt(amount) - partyDelta > 0n) {
      credits.push({ to: normalizeSuiAddress(address), asset: normalizeAsset('sui', coinType) });
    }
  }
  for (const [key, partyDelta] of remaining) {
    if (-partyDelta > 0n) {
      const sep = key.indexOf('|');
      credits.push({
        to: key.slice(0, sep),
        asset: normalizeAsset('sui', key.slice(sep + 1)),
      });
    }
  }
  return credits;
}

async function suiSweptCredits(
  nodes: readonly SuiEventNode[],
  packageId: string | undefined,
): Promise<Credit[]> {
  if (packageId === undefined || nodes.length === 0) return [];
  const events = nodes.flatMap(({ contents }) => {
    const type = contents?.type?.repr;
    const bcs = contents?.bcs;
    if (typeof type !== 'string' || typeof bcs !== 'string') return [];
    return [{ type, bcs: Uint8Array.from(atob(bcs), (ch) => ch.charCodeAt(0)) }];
  });
  if (events.length === 0) return [];
  const { decodeSuiPaymentReceipt } = await import('@zkpay/sdk/sui/pay');
  const { settlements } = decodeSuiPaymentReceipt({ events, balanceChanges: [] }, { packageId });
  return settlements.map(({ deposit, coinType }) => ({
    to: normalizeSuiAddress(deposit),
    asset: normalizeAsset('sui', coinType),
  }));
}

const readSuiTx: ReadTx = async (node, question) => {
  const { hash, fetchFn } = question;
  const answer = await postJson<SuiAnswer>(node, { query: SUI_TX_QUERY, variables: { digest: hash } }, fetchFn);
  if (answer?.errors !== undefined) return undefined;
  const tx = answer?.data?.transaction;
  if (tx === null || tx === undefined) return tx;

  const { status, checkpoint, balanceChangesJson, objectChanges, events } = tx.effects;
  const isConfirmed = checkpoint !== null;
  if (status === 'FAILURE') return { outcome: 'failed', isConfirmed };
  if (status !== 'SUCCESS' || balanceChangesJson === null) return { outcome: 'unknown', isConfirmed };
  const allObjectChanges = await readAllSuiObjectChanges(node, hash, objectChanges, fetchFn);
  if (allObjectChanges === undefined) return { outcome: 'unknown', isConfirmed };
  const partyDeltas = suiPartyCoinDeltas(allObjectChanges);
  if (partyDeltas === undefined) return { outcome: 'unknown', isConfirmed };
  const swept = await suiSweptCredits(events?.nodes ?? [], trustedSuiPackageId(question)).catch(() => []);
  return { outcome: 'succeeded', isConfirmed, credits: [...suiCredits(balanceChangesJson, partyDeltas), ...swept] };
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
    if (facts && (facts.outcome !== 'unknown' || !facts.isConfirmed)) return facts;
    if (facts || best === undefined) best = facts;
  }
  return best;
}
