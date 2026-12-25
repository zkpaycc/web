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
import type { Payment } from '@zkpay/sdk';
import { decodeFunctionResult, encodeFunctionData, hexToBytes, bytesToHex, type Address } from 'viem';
import type { Coin } from './money.ts';
import { PAY_ADAPTERS, resolvePaymentDisplay, type PaymentDisplay } from './registry.ts';
import { createReaderForFamily, getRpcUrlsForNetwork, type RpcOverrides } from './rpc.ts';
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
  | { readonly kind: 'unknown_term'; readonly decoded: DecodedId; readonly tags: readonly number[] };

export type VerificationStop =
  | TermsStop
  | { readonly kind: 'anchor_failed'; readonly decoded: DecodedId; readonly reason: string }
  | { readonly kind: 'rpc_unreachable'; readonly decoded: DecodedId; readonly reason: string }
  | {
      readonly kind: 'mismatch';
      readonly decoded: DecodedId;
      readonly source: 'zkpay' | 'network';
      readonly hosts: readonly string[];
    };

export type CrossCheckState =
  | { readonly kind: 'checked'; readonly sources: readonly ('network' | 'zkpay')[] }
  | { readonly kind: 'unchecked'; readonly reason: 'unreachable' | 'not_deployed' }
  /** Solana and Sui have no contract that could be asked for the address. */
  | { readonly kind: 'computed_here' };

export interface VerifiedPayment extends PaymentTerms {
  readonly ok: true;
  readonly anchor: VerifiedAnchor;
  readonly deposit: Deposit;
  readonly paymentRequest: PaymentRequest;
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
  readonly rpcOverrideUrls?: RpcOverrides;
  readonly fetchFn?: typeof fetch;
  readonly openReader?: typeof createReaderForFamily;
  readonly suiPayUriVerified?: boolean;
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

  const notUnderstood = decoded.unknownTerms.filter(({ mustUnderstand }) => mustUnderstand);
  if (mode === 'checkout' && (!decoded.payable || notUnderstood.length > 0)) {
    return stopWith({ kind: 'unknown_term', decoded, tags: notUnderstood.map(({ tag }) => tag) });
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

function hostOf(url: string): string {
  return URL.canParse(url) ? new URL(url).host : url;
}

function openSources(
  { decoded, display }: PaymentTerms,
  { rpcOverrideUrls, openReader = createReaderForFamily }: PipelineOptions,
): NetworkSources {
  const family = decoded.familyName ?? '';
  const urls = getRpcUrlsForNetwork(display.caip2, rpcOverrideUrls);
  const [first, second, ...others] = urls;
  const witnesses = [second, first, ...others].filter((url) => url !== undefined);
  return {
    firstUrl: first,
    reader: first === undefined ? undefined : openReader(family, urls),
    witnesses: witnesses.map((url) => ({ host: hostOf(url), reader: openReader(family, url) })),
  };
}

async function verifyAnchor(
  terms: PaymentTerms,
  { reader, witnesses: [second, first] }: NetworkSources,
): Promise<{ readonly ok: true; readonly anchor: VerifiedAnchor } | Stopped<VerificationStop>> {
  const { decoded } = terms;
  const adapter = adapterOf(terms);
  const check = await adapter.checkAnchor(decoded, reader === undefined ? undefined : { reader });
  if (check.status === 'unsupported') return stopWith({ kind: 'anchor_failed', decoded, reason: check.reason });
  if (check.status === 'unchecked') return stopWith({ kind: 'rpc_unreachable', decoded, reason: check.reason });

  const isReadFromNetwork = decoded.familyName !== 'eip155';
  if (isReadFromNetwork && first !== undefined && second !== undefined) {
    const secondCheck = await adapter.checkAnchor(decoded, { reader: second.reader });
    if (secondCheck.status === 'unsupported') {
      return stopWith({ kind: 'mismatch', decoded, source: 'network', hosts: [first.host, second.host] });
    }
  }
  return { ok: true, anchor: check.anchor };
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

const canLookUpAddress = ({ decoded }: PaymentTerms): boolean => decoded.familyName === 'eip155';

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

/** Known before the check ends, because on some networks nobody but zkpay could confirm the address. */
export function isComputedHere(
  terms: PaymentTerms,
  payment: VerifiedPayment | undefined,
  apiBaseUrl: string | null,
): boolean {
  if (payment !== undefined) return payment.crossCheck.kind === 'computed_here';
  return !canLookUpAddress(terms) && !apiBaseUrl;
}

function crossCheckFrom(network: SecondOpinion, zkpay: SecondOpinion): CrossCheckState {
  const sources = [
    ...(network === 'agrees' ? (['network'] as const) : []),
    ...(zkpay === 'agrees' ? (['zkpay'] as const) : []),
  ];
  if (sources.length > 0) return { kind: 'checked', sources };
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

export async function readReceivedBalance(payment: VerifiedPayment): Promise<bigint | undefined> {
  const balances = await tryReadBalances(payment, payment.deposit, payment.reader);
  return balances && sumOf(balances);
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
  const anchored = await verifyAnchor(terms, sources);
  if (!anchored.ok) return anchored;

  const { anchor } = anchored;
  const deposit = await adapter.deriveDeposit(decoded, anchor);
  const factory = adapter.formatAddress(anchor.anchor, decoded.fields.networkRef);
  const { reader, witnesses, firstUrl } = sources;
  const [network, zkpay, destinationCheck, readBalances] = await Promise.all([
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
  // The SDK takes a token balance on EVM for zero when the network gives no answer.
  const balances = isNetworkSilent && sumOf(readBalances ?? []) === 0n ? undefined : readBalances;
  return {
    ...terms,
    ok: true,
    anchor,
    deposit,
    paymentRequest: paymentRequestFor({ decoded, deposit }, decoded.terms.amount, options.suiPayUriVerified),
    crossCheck: crossCheckFrom(network.opinion, zkpay.opinion),
    destinationCheck,
    apiPayment: zkpay.payment,
    apiDegraded: zkpay.opinion === 'unreachable',
    rpcDegraded: balances === undefined || isNetworkSilent,
    activeRpcUrl: firstUrl,
    reader,
    balances: balances ?? [],
  };
}

export async function runPaymentPipeline(
  text: string,
  options: PipelineOptions = {},
): Promise<PaymentPipelineResult> {
  const reading = readPaymentTerms(text, options.mode);
  return reading.ok ? verifyPayment(reading.terms, options) : reading;
}
