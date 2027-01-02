import {
  IdError,
  decodeId,
  digest,
  digestHex,
  paymentRef,
  type AnyFamilyAdapter,
  type Balance,
  type DecodedId,
  type Deposit,
  type DestinationCheck,
  type Eip155Reader,
  type PaymentRequest,
  type VerifiedAnchor,
} from '@zkpay/core';
import type { RegistryClient } from '@zkpay/registry';
import type { Payment } from '@zkpay/sdk';
import {
  decodeAbiParameters,
  decodeFunctionResult,
  encodeFunctionData,
  hexToBytes,
  bytesToHex,
  pad,
  toEventSelector,
  zeroAddress,
  type Address,
  type Hex,
} from 'viem';
import {
  decodeSolanaPubkeyRaw,
  deriveSolanaDepositPda,
  parseSolanaLogLines,
} from '@zkpay/sdk/solana';
import { normalizeSuiAddress } from '@zkpay/sdk/sui';
import type { Coin } from './money.ts';
import {
  PAY_ADAPTERS,
  hasSuiDeployment,
  listedContract,
  listedSuiDeployment,
  resolvePaymentDisplay,
  type PaymentDisplay,
} from './registry.ts';
import { createReaderForFamily, getRpcUrlsForNetwork, hostOf, type RpcOverrides } from './rpc.ts';
import { readPayment } from './zkpay-api.ts';

const DEPOSIT_ADDRESS_VIEW_ABI = [
  {
    type: 'function',
    name: 'depositAddress',
    stateMutability: 'view',
    inputs: [
      { name: 'destination', type: 'address' },
      { name: 'digest', type: 'bytes32' },
    ],
    outputs: [{ name: '', type: 'address' }],
  },
] as const;

/** `sui:pay` stays off until a test with a live wallet shows where it leaves the money. */
export const SUI_PAY_URI_VERIFIED = false as const;

export interface PaymentTerms {
  readonly id: string;
  readonly decoded: DecodedId;
  readonly digestHex: string;
  readonly paymentRef: string;
  readonly display: PaymentDisplay;
  readonly coin: Coin;
  readonly destination: string;
  readonly caseSensitive: boolean;
}

export type TermsStop =
  | { readonly kind: 'damaged' }
  | { readonly kind: 'mixed_case' }
  | { readonly kind: 'unsupported'; readonly decoded: DecodedId; readonly reason: string }
  | { readonly kind: 'unknown_term'; readonly decoded: DecodedId };

export type VerificationStop =
  | TermsStop
  | { readonly kind: 'anchor_failed'; readonly decoded: DecodedId; readonly reason: 'anchor-mismatch' | 'not-listed' }
  | { readonly kind: 'other_contract'; readonly decoded: DecodedId; readonly hosts: readonly string[] }
  | { readonly kind: 'rpc_unreachable'; readonly decoded: DecodedId }
  | {
      readonly kind: 'mismatch';
      readonly decoded: DecodedId;
      readonly source: 'zkpay' | 'network';
      readonly hosts: readonly string[];
    };

export type CrossCheckState =
  | { readonly kind: 'checked' }
  | { readonly kind: 'unchecked'; readonly reason: 'unreachable' | 'not_deployed' }
  /** Solana and Sui have no contract that could be asked for the address. */
  | { readonly kind: 'computed_here' };

export interface VerifiedPayment extends PaymentTerms {
  readonly ok: true;
  readonly anchor: VerifiedAnchor;
  readonly deposit: Deposit;
  readonly crossCheck: CrossCheckState;
  readonly destinationCheck: DestinationCheck;
  readonly apiPayment: Payment | null;
  readonly apiDegraded: boolean;
  readonly rpcDegraded: boolean;
  readonly activeRpcUrl: string | undefined;
  readonly reader: unknown;
  readonly balances: readonly Balance[];
}

interface Stopped<Stop extends VerificationStop> {
  readonly ok: false;
  readonly stop: Stop;
}

export type TermsReading = { readonly ok: true; readonly terms: PaymentTerms } | Stopped<TermsStop>;
export type PaymentPipelineResult = VerifiedPayment | Stopped<VerificationStop>;

export interface PipelineOptions {
  /** The explorer also opens a payment with terms that this page must understand and doesn't (`SPEC.md` 3.1). */
  readonly mode?: 'checkout' | 'explorer';
  readonly apiBaseUrl?: string | null;
  readonly registry?: RegistryClient;
  readonly rpcOverrideUrls?: RpcOverrides;
  readonly fetchFn?: typeof fetch;
  readonly openReader?: typeof createReaderForFamily;
  readonly readSweptHistory?: boolean;
}

function stopWith<Stop extends VerificationStop>(stop: Stop): Stopped<Stop> {
  return { ok: false, stop };
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

function supportingAdapter({ familyName, fields }: DecodedId): AnyFamilyAdapter | undefined {
  const adapter = familyName === undefined ? undefined : PAY_ADAPTERS.getByFamily(familyName);
  return adapter?.schemes.includes(fields.scheme) === true ? adapter : undefined;
}

function adapterOf({ decoded }: PaymentTerms): AnyFamilyAdapter {
  const adapter = supportingAdapter(decoded);
  if (adapter === undefined) throw new Error('These terms were read without an adapter');
  return adapter;
}

function decodeOrStop(text: string): DecodedId | Stopped<TermsStop> {
  try {
    return decodeId(text);
  } catch (error) {
    const isMixedCase = error instanceof IdError && error.code === 'ID_TEXT_CASE';
    return stopWith({ kind: isMixedCase ? 'mixed_case' : 'damaged' });
  }
}

export function readPaymentTerms(text: string, mode: PipelineOptions['mode'] = 'checkout'): TermsReading {
  const decoded = decodeOrStop(text.trim());
  if ('ok' in decoded) return decoded;

  const hasUnknownTerm = decoded.unknownTerms.some(({ mustUnderstand }) => mustUnderstand);
  if (mode === 'checkout' && (!decoded.payable || hasUnknownTerm)) {
    return stopWith({ kind: 'unknown_term', decoded });
  }

  const adapter = supportingAdapter(decoded);
  const { family, scheme, destination, networkRef } = decoded.fields;
  if (adapter === undefined) {
    const reason = `Unsupported scheme ${decoded.familyName ?? String(family)}/${String(scheme)}`;
    return stopWith({ kind: 'unsupported', decoded, reason });
  }

  const display = resolvePaymentDisplay(decoded, adapter);
  const { assetRef, registryAsset } = display;
  return {
    ok: true,
    terms: {
      id: text.trim().toLowerCase(),
      decoded,
      digestHex: digestHex(decoded.payload),
      paymentRef: paymentRef(digest(decoded.payload)),
      display,
      coin: { symbol: registryAsset?.symbol, decimals: assetRef.decimals, isNative: assetRef.raw === null },
      destination: adapter.formatAddress(destination, networkRef),
      caseSensitive: decoded.familyName === 'solana',
    },
  };
}

interface Witness {
  readonly host: string;
  readonly reader: unknown;
}

interface NetworkSources {
  readonly firstUrl: string | undefined;
  readonly reader: unknown;
  /** The second source leads, because `reader` already asks the first. */
  readonly witnesses: readonly Witness[];
}

function openSources(
  { decoded, display }: PaymentTerms,
  { rpcOverrideUrls, openReader = createReaderForFamily }: PipelineOptions,
): NetworkSources {
  const open = (from: string | readonly string[]): unknown =>
    openReader(decoded.familyName ?? '', from, decoded.fields.networkRef);
  const urls = getRpcUrlsForNetwork(display.caip2, rpcOverrideUrls);
  const [first, second, ...others] = urls;
  const witnesses = [second, first, ...others].filter((url) => url !== undefined);
  return {
    firstUrl: first,
    reader: first === undefined ? undefined : open(urls),
    witnesses: witnesses.map((url) => ({ host: hostOf(url), reader: open(url) })),
  };
}

const canLookUpAddress = ({ decoded }: PaymentTerms): boolean => decoded.familyName === 'eip155';

interface ContractAnswer {
  readonly host: string;
  /** Missing when the source shows something else in the place of the listed contract. */
  readonly anchor?: VerifiedAnchor;
}

async function askAboutContract(
  terms: PaymentTerms,
  { host, reader }: Witness,
): Promise<ContractAnswer | undefined> {
  const check = await adapterOf(terms).checkAnchor(terms.decoded, { reader });
  if (check.status === 'verified') return { host, anchor: check.anchor };
  const knowsNothing = check.status === 'unchecked' || check.reason === 'network-mismatch';
  return knowsNothing ? undefined : { host };
}

async function compareAnswers(
  terms: PaymentTerms,
  witnesses: readonly Witness[],
): Promise<readonly ContractAnswer[]> {
  const asked = await Promise.all(witnesses.slice(0, 2).map((witness) => askAboutContract(terms, witness)));
  const answers = asked.filter((answer) => answer !== undefined);
  const others = witnesses.slice(2);
  return answers.length > 0 || others.length === 0 ? answers : compareAnswers(terms, others);
}

type AnchorResult = { readonly ok: true; readonly anchor: VerifiedAnchor } | Stopped<VerificationStop>;

async function verifyAnchor(
  terms: PaymentTerms,
  witnesses: readonly Witness[],
  registry?: RegistryClient,
): Promise<AnchorResult> {
  const { decoded, display } = terms;
  const { anchor, networkRef } = decoded.fields;
  const adapter = adapterOf(terms);
  if (canLookUpAddress(terms)) {
    const check = await adapter.checkAnchor(decoded);
    if (check.status === 'verified') return { ok: true, anchor: check.anchor };
    return stopWith({ kind: 'anchor_failed', decoded, reason: 'anchor-mismatch' });
  }

  if (decoded.familyName === 'sui') {
    if (!hasSuiDeployment(display.caip2, registry)) {
      return stopWith({ kind: 'anchor_failed', decoded, reason: 'not-listed' });
    }
    const answers = await compareAnswers(terms, witnesses);
    const hosts = answers.filter((answer) => answer.anchor === undefined).map(({ host }) => host);
    if (hosts.length > 0) return stopWith({ kind: 'other_contract', decoded, hosts });
    const confirmed = answers[0]?.anchor;
    if (confirmed === undefined) return stopWith({ kind: 'rpc_unreachable', decoded });
    const packageId = confirmed.constants['packageId'];
    const rootId = confirmed.constants['rootId'];
    if (
      typeof packageId !== 'string' ||
      typeof rootId !== 'string' ||
      listedSuiDeployment(display.caip2, packageId, rootId, registry) === undefined
    ) {
      return stopWith({ kind: 'anchor_failed', decoded, reason: 'not-listed' });
    }
    return { ok: true, anchor: confirmed };
  }

  const listed = listedContract(display.caip2, adapter.formatAddress(anchor, networkRef), registry);
  if (listed === undefined) return stopWith({ kind: 'anchor_failed', decoded, reason: 'not-listed' });

  const answers = await compareAnswers(terms, witnesses);
  const hosts = answers.filter((answer) => answer.anchor === undefined).map(({ host }) => host);
  if (hosts.length > 0) return stopWith({ kind: 'other_contract', decoded, hosts });
  const confirmed = answers[0]?.anchor;
  return confirmed === undefined ? stopWith({ kind: 'rpc_unreachable', decoded }) : { ok: true, anchor: confirmed };
}

type SecondOpinion = 'agrees' | 'disagrees' | 'unreachable' | 'not_deployed' | 'none';

async function askFactory(
  { destination, digestHex: idDigest }: PaymentTerms,
  factory: string,
  deposit: Deposit,
  reader: Eip155Reader,
): Promise<SecondOpinion> {
  try {
    const code = await reader.getCode(factory);
    if (code.length === 0) return 'not_deployed';
    const call = { abi: DEPOSIT_ADDRESS_VIEW_ABI, functionName: 'depositAddress' } as const;
    const args = [destination as Address, `0x${idDigest}`] as const;
    const data = await reader.call({ to: factory, data: hexToBytes(encodeFunctionData({ ...call, args })) });
    const answer = decodeFunctionResult({ ...call, data: bytesToHex(data) });
    return bytesEqual(hexToBytes(answer), deposit.raw) ? 'agrees' : 'disagrees';
  } catch {
    return 'unreachable';
  }
}

interface NetworkOpinion {
  readonly opinion: SecondOpinion;
  readonly hosts: readonly string[];
}

async function askNetwork(
  terms: PaymentTerms,
  factory: string,
  deposit: Deposit,
  witnesses: readonly Witness[],
): Promise<NetworkOpinion> {
  if (!canLookUpAddress(terms)) return { opinion: 'none', hosts: [] };
  for (const { host, reader } of witnesses) {
    const opinion = await askFactory(terms, factory, deposit, reader as Eip155Reader);
    if (opinion !== 'unreachable') return { opinion, hosts: [host] };
  }
  return { opinion: 'unreachable', hosts: [] };
}

interface ZkpayOpinion {
  readonly opinion: SecondOpinion;
  readonly payment: Payment | null;
}

async function askZkpay(
  terms: PaymentTerms,
  deposit: Deposit,
  { apiBaseUrl, fetchFn = globalThis.fetch }: PipelineOptions,
): Promise<ZkpayOpinion> {
  if (!apiBaseUrl) return { opinion: 'none', payment: null };
  const answer = await readPayment(apiBaseUrl, terms.id, { fetchFn });
  if (answer.kind === 'not_registered') return { opinion: 'none', payment: null };
  if (answer.kind !== 'payment') return { opinion: 'unreachable', payment: null };

  const { payment } = answer;
  const isSameAddress = (): boolean => {
    try {
      return bytesEqual(adapterOf(terms).parseAddress(payment.deposit_address), deposit.raw);
    } catch {
      return false;
    }
  };
  const agrees = payment.digest.toLowerCase() === terms.digestHex && isSameAddress();
  return { opinion: agrees ? 'agrees' : 'disagrees', payment };
}

async function tryReadBalances(
  terms: PaymentTerms,
  deposit: Deposit,
  reader: unknown,
): Promise<readonly Balance[] | undefined> {
  if (reader === undefined) return undefined;
  return adapterOf(terms)
    .readBalances(deposit, [terms.display.assetRef], reader)
    .catch(() => undefined);
}

async function checkDestination(terms: PaymentTerms, reader: unknown): Promise<DestinationCheck> {
  if (reader === undefined) return { status: 'unchecked', reason: 'no-check-for-family' };
  const { destination, networkRef } = terms.decoded.fields;
  return adapterOf(terms)
    .checkDestination(destination, networkRef, reader)
    .catch((): DestinationCheck => ({ status: 'unchecked', reason: 'reader-failed' }));
}

export function isComputedHere(
  terms: PaymentTerms,
  payment: VerifiedPayment | undefined,
  apiBaseUrl: string | null,
): boolean {
  if (payment !== undefined) return payment.crossCheck.kind === 'computed_here';
  return !canLookUpAddress(terms) && !apiBaseUrl;
}

function crossCheckFrom(network: SecondOpinion, zkpay: SecondOpinion): CrossCheckState {
  if (network === 'agrees' || zkpay === 'agrees') return { kind: 'checked' };
  if (network === 'none') return { kind: 'computed_here' };
  return { kind: 'unchecked', reason: network === 'not_deployed' ? 'not_deployed' : 'unreachable' };
}

export function paymentRequestFor(
  { decoded, deposit }: Pick<VerifiedPayment, 'decoded' | 'deposit'>,
  amount: bigint | undefined,
  isSuiPayVerified: boolean = SUI_PAY_URI_VERIFIED,
): PaymentRequest {
  const bareAddress: PaymentRequest = { kind: 'address', address: deposit.address };
  if (decoded.familyName === 'sui' && !isSuiPayVerified) return bareAddress;

  const terms = amount === undefined ? decoded.terms : { ...decoded.terms, amount };
  const request = supportingAdapter(decoded)?.paymentRequest({ ...decoded, terms }, deposit) ?? bareAddress;
  const namesRegistry = request.kind === 'uri' && /[?&]registry=/i.test(request.uri);
  return request.address === deposit.address && !namesRegistry ? request : bareAddress;
}

const SWEPT_TOPIC = toEventSelector('Swept(address,address,address,bytes32,uint256,uint256,bool)');
const HISTORICAL_LOG_TIMEOUT_MS = 4_000;
const MAX_SOLANA_SIGNATURES = 50;
const MAX_SUI_EVENT_PAGES = 5;
const SUI_SWEPT_EVENTS_QUERY = `query ($type: String!, $after: String) {
  events(filter: { type: $type }, first: 50, after: $after) {
    pageInfo { hasNextPage endCursor }
    edges {
      node {
        contents {
          type { repr }
          bcs
        }
      }
    }
  }
}`;

const HISTORICAL_FETCHERS = new WeakMap<VerifiedPayment, typeof fetch | undefined>();

async function postRpcJson<T>(url: string, body: unknown, fetchFn: typeof fetch): Promise<T | undefined> {
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(HISTORICAL_LOG_TIMEOUT_MS),
    });
    return res.ok ? ((await res.json()) as T) : undefined;
  } catch {
    return undefined;
  }
}

async function readEvmSweptTotal(payment: VerifiedPayment, url: string, fetchFn: typeof fetch): Promise<bigint> {
  const factory = `0x${bytesToHex(payment.anchor.anchor).slice(2)}`;
  const asset = (payment.display.contractAddress ?? zeroAddress) as Address;
  const answer = await postRpcJson<{ readonly result?: readonly { readonly data: Hex }[]; readonly error?: unknown }>(
    url,
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'eth_getLogs',
      params: [
        {
          address: factory,
          fromBlock: '0x0',
          toBlock: 'latest',
          topics: [SWEPT_TOPIC, pad(payment.deposit.address as Address), pad(asset)],
        },
      ],
    },
    fetchFn,
  );
  const logs = answer?.error === undefined && Array.isArray(answer?.result) ? (answer.result as readonly { readonly data: Hex }[]) : [];
  let total = 0n;
  for (const log of logs) {
    try {
      const [, amount, fee] = decodeAbiParameters(
        [{ type: 'bytes32' }, { type: 'uint256' }, { type: 'uint256' }, { type: 'bool' }],
        log.data,
      );
      total += amount + fee;
    } catch {
      continue;
    }
  }
  return total;
}

function hexDigestToBytes(digestHex: string): Uint8Array {
  return hexToBytes((digestHex.startsWith('0x') ? digestHex : `0x${digestHex}`) as Hex);
}

async function readSolanaSweptTotal(payment: VerifiedPayment, url: string, fetchFn: typeof fetch): Promise<bigint> {
  interface SigEntry {
    readonly signature: string;
    readonly err?: unknown;
  }
  const sigAnswer = await postRpcJson<{
    readonly result?: readonly SigEntry[];
    readonly error?: unknown;
  }>(
    url,
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'getSignaturesForAddress',
      params: [payment.deposit.address, { limit: MAX_SOLANA_SIGNATURES, commitment: 'confirmed' }],
    },
    fetchFn,
  );
  const entries = sigAnswer?.error === undefined && Array.isArray(sigAnswer?.result) ? (sigAnswer.result as readonly SigEntry[]) : [];
  if (entries.length === 0) return 0n;
  const programBytes = payment.anchor.anchor;
  const adapter = adapterOf(payment);
  const programId = adapter.formatAddress(programBytes, payment.decoded.fields.networkRef);
  const expectedMint = payment.display.contractAddress;
  const targetDeposit = payment.deposit.address;

  let total = 0n;
  const validSigs = entries.filter((entry) => entry.err == null).map((entry) => entry.signature);
  const txs = await Promise.all(
    validSigs.map((sig) =>
      postRpcJson<{
        readonly result?: { readonly meta?: { readonly err?: unknown; readonly logMessages?: readonly string[] | null } | null } | null;
      }>(
        url,
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'getTransaction',
          params: [sig, { commitment: 'confirmed', encoding: 'jsonParsed', maxSupportedTransactionVersion: 1 }],
        },
        fetchFn,
      ),
    ),
  );
  for (const txAnswer of txs) {
    const meta = txAnswer?.result?.meta;
    if (!meta || meta.err != null || !meta.logMessages) continue;
    for (const entry of parseSolanaLogLines(meta.logMessages, programId)) {
      if (entry.kind !== 'swept') continue;
      if (expectedMint === undefined ? !entry.isNative : entry.isNative || entry.mint !== expectedMint) continue;
      try {
        const derived = deriveSolanaDepositPda(
          programBytes,
          decodeSolanaPubkeyRaw(entry.destination),
          hexDigestToBytes(entry.digestHex),
        ).address;
        if (derived === targetDeposit) total += entry.merchantAmount + entry.fee;
      } catch {
        continue;
      }
    }
  }
  return total;
}

function normalizeSuiCoinType(raw: string): string {
  const [address = '', ...rest] = raw.split('::');
  const prefixed = address.startsWith('0x') ? address : `0x${address}`;
  return [normalizeSuiAddress(prefixed), ...rest].join('::');
}

async function readSuiSweptTotal(payment: VerifiedPayment, url: string, fetchFn: typeof fetch): Promise<bigint> {
  const { packageId } = payment.anchor.constants;
  if (typeof packageId !== 'string') return 0n;
  const eventType = `${normalizeSuiAddress(packageId)}::deposit::Swept`;
  const expectedCoinType = normalizeSuiCoinType(
    payment.display.contractAddress ?? '0x0000000000000000000000000000000000000000000000000000000000000002::sui::SUI',
  );
  const events: { readonly type: string; readonly bcs: Uint8Array }[] = [];
  let after: string | null = null;
  interface SuiSweptEventsResponse {
    readonly errors?: readonly unknown[];
    readonly data?: {
      readonly events?: {
        readonly pageInfo?: { readonly hasNextPage?: boolean; readonly endCursor?: string | null };
        readonly edges?: readonly {
          readonly node?: {
            readonly contents?: { readonly type?: { readonly repr?: string }; readonly bcs?: string | null } | null;
          } | null;
        }[];
      } | null;
    } | null;
  }
  for (let page = 0; page < MAX_SUI_EVENT_PAGES; page += 1) {
    const answer: SuiSweptEventsResponse | undefined = await postRpcJson<SuiSweptEventsResponse>(
      url,
      { query: SUI_SWEPT_EVENTS_QUERY, variables: { type: eventType, after } },
      fetchFn,
    );
    if (answer?.errors !== undefined || !answer?.data?.events) break;
    for (const edge of answer.data.events.edges ?? []) {
      const type = edge.node?.contents?.type?.repr;
      const bcs = edge.node?.contents?.bcs;
      if (typeof type === 'string' && typeof bcs === 'string') {
        events.push({ type, bcs: Uint8Array.from(atob(bcs), (ch) => ch.charCodeAt(0)) });
      }
    }
    if (!answer.data.events.pageInfo?.hasNextPage) break;
    after = answer.data.events.pageInfo.endCursor ?? null;
    if (after === null) break;
  }
  if (events.length === 0) return 0n;
  const { decodeSuiPaymentReceipt } = await import('@zkpay/sdk/sui/pay');
  const { settlements } = decodeSuiPaymentReceipt(
    { events, balanceChanges: [] },
    { packageId, deposit: payment.deposit.address },
  );
  return settlements
    .filter(({ coinType }) => normalizeSuiCoinType(coinType) === expectedCoinType)
    .reduce((sum, { merchantAmount, feeAmount }) => sum + merchantAmount + feeAmount, 0n);
}

export async function readHistoricalSweptTotal(
  payment: VerifiedPayment,
  fetchFn?: typeof fetch,
): Promise<bigint> {
  const url = payment.activeRpcUrl;
  const effectiveFetch = fetchFn ?? HISTORICAL_FETCHERS.get(payment);
  if (url === undefined || effectiveFetch === undefined) return 0n;
  try {
    switch (payment.decoded.familyName) {
      case 'eip155':
        return await readEvmSweptTotal(payment, url, effectiveFetch);
      case 'solana':
        return await readSolanaSweptTotal(payment, url, effectiveFetch);
      case 'sui':
        return await readSuiSweptTotal(payment, url, effectiveFetch);
      default:
        return 0n;
    }
  } catch {
    return 0n;
  }
}

function addSweptToBalances(
  balances: readonly Balance[],
  assetRef: VerifiedPayment['display']['assetRef'],
  sweptTotal: bigint,
): readonly Balance[] {
  if (sweptTotal <= 0n) return balances;
  if (balances.length === 0) return [{ asset: assetRef, amount: sweptTotal }];
  const [first, ...rest] = balances;
  return first === undefined ? balances : [{ ...first, amount: first.amount + sweptTotal }, ...rest];
}

export async function readReceivedBalance(
  payment: VerifiedPayment,
  fetchFn?: typeof fetch,
): Promise<bigint | undefined> {
  const [balances, sweptTotal] = await Promise.all([
    tryReadBalances(payment, payment.deposit, payment.reader),
    readHistoricalSweptTotal(payment, fetchFn),
  ]);
  if (balances === undefined) return sweptTotal > 0n ? sweptTotal : undefined;
  return sumOf(balances) + sweptTotal;
}

export function networkUrlOf({ activeRpcUrl, display }: VerifiedPayment): string {
  if (activeRpcUrl === undefined) throw new Error(`This page has no source for ${display.networkName}`);
  return activeRpcUrl;
}

export function sumOf(balances: readonly Balance[]): bigint {
  return balances.reduce((sum, { amount }) => sum + amount, 0n);
}

export async function verifyPayment(
  terms: PaymentTerms,
  options: PipelineOptions = {},
): Promise<PaymentPipelineResult> {
  const { decoded } = terms;
  const adapter = adapterOf(terms);
  const sources = openSources(terms, options);
  const anchored = await verifyAnchor(terms, sources.witnesses, options.registry);
  if (!anchored.ok) return anchored;

  const { anchor } = anchored;
  const deposit = await adapter.deriveDeposit(decoded, anchor);
  const factory = adapter.formatAddress(anchor.anchor, decoded.fields.networkRef);
  const { reader, witnesses, firstUrl } = sources;
  const [network, zkpay, destinationCheck, balances] = await Promise.all([
    askNetwork(terms, factory, deposit, witnesses),
    askZkpay(terms, deposit, options),
    checkDestination(terms, reader),
    tryReadBalances(terms, deposit, reader),
  ]);

  if (network.opinion === 'disagrees') {
    return stopWith({ kind: 'mismatch', decoded, source: 'network', hosts: network.hosts });
  }
  if (zkpay.opinion === 'disagrees') return stopWith({ kind: 'mismatch', decoded, source: 'zkpay', hosts: [] });

  const isNetworkSilent =
    network.opinion === 'unreachable' &&
    destinationCheck.status === 'unchecked' &&
    destinationCheck.reason === 'reader-failed';
  const result: VerifiedPayment = {
    ...terms,
    ok: true,
    anchor,
    deposit,
    crossCheck: crossCheckFrom(network.opinion, zkpay.opinion),
    destinationCheck,
    apiPayment: zkpay.payment,
    apiDegraded: zkpay.opinion === 'unreachable',
    rpcDegraded: balances === undefined || isNetworkSilent,
    activeRpcUrl: firstUrl,
    reader,
    balances: balances ?? [],
  };
  const canQueryLogs = options.readSweptHistory ?? options.openReader === undefined;
  const effectiveFetch = canQueryLogs ? (options.fetchFn ?? globalThis.fetch) : undefined;
  HISTORICAL_FETCHERS.set(result, effectiveFetch);
  if (zkpay.payment === null && effectiveFetch !== undefined) {
    const sweptTotal = await readHistoricalSweptTotal(result, effectiveFetch);
    if (sweptTotal > 0n) {
      const merged = addSweptToBalances(balances ?? [], terms.display.assetRef, sweptTotal);
      const updated: VerifiedPayment = { ...result, balances: merged };
      HISTORICAL_FETCHERS.set(updated, effectiveFetch);
      return updated;
    }
  }
  return result;
}

export async function runPaymentPipeline(
  text: string,
  options: PipelineOptions = {},
): Promise<PaymentPipelineResult> {
  const reading = readPaymentTerms(text, options.mode);
  return reading.ok ? verifyPayment(reading.terms, options) : reading;
}
