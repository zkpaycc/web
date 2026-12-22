import {
  IdError,
  decodeId,
  digest,
  digestHex,
  paymentRef,
  type Balance,
  type DecodedId,
  type Deposit,
  type DestinationCheck,
  type Eip155Reader,
  type PaymentRequest,
  type VerifiedAnchor,
} from '@zkpay/core';
import type { Payment } from '@zkpay/sdk';
import { decodeFunctionResult, encodeFunctionData, type Address, type Hex } from 'viem';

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
import {
  PAY_ADAPTERS,
  createReaderForFamily,
  getRpcUrlsForNetwork,
  resolvePaymentDisplay,
  type ResolvedPaymentAssetDisplay,
} from './rpc.ts';

export type VerificationStop =
  | { readonly kind: 'damaged'; readonly message: string; readonly code?: string; readonly rule?: string }
  | { readonly kind: 'mixed_case' }
  | { readonly kind: 'unsupported'; readonly decoded: DecodedId; readonly reason: string }
  | { readonly kind: 'unknown_term'; readonly decoded: DecodedId; readonly tags: readonly number[] }
  | { readonly kind: 'anchor_failed'; readonly decoded: DecodedId; readonly reason: string }
  | {
      readonly kind: 'rpc_unreachable';
      readonly decoded: DecodedId;
      readonly display: ResolvedPaymentAssetDisplay;
      readonly reason: string;
    }
  | {
      readonly kind: 'mismatch';
      readonly decoded: DecodedId;
      readonly source: string;
      readonly derivedAddress: string;
      readonly conflictingAddress: string;
      readonly hosts?: readonly string[];
    };

export type CrossCheckState =
  | { readonly kind: 'checked'; readonly sources: readonly string[] }
  | { readonly kind: 'unchecked'; readonly reason: string }
  | { readonly kind: 'computed_here' };

export interface RiskWarning {
  readonly flagged: boolean;
  readonly reason?: string;
}

export interface VerifiedPaymentPipelineResult {
  readonly ok: true;
  readonly id: string;
  readonly decoded: DecodedId;
  readonly digestHex: string;
  readonly paymentRef: string;
  readonly display: ResolvedPaymentAssetDisplay;
  readonly destinationFormatted: string;
  readonly destinationCaseSensitive: boolean;
  readonly anchor: VerifiedAnchor;
  readonly deposit: Deposit;
  readonly paymentRequest: PaymentRequest;
  readonly crossCheck: CrossCheckState;
  readonly destinationCheck: DestinationCheck;
  readonly risk: RiskWarning;
  readonly apiPayment: Payment | null;
  readonly apiDegraded: boolean;
  readonly rpcDegraded: boolean;
  readonly activeRpcUrl: string | undefined;
  readonly balances: readonly Balance[];
}

export type PaymentPipelineResult =
  | VerifiedPaymentPipelineResult
  | { readonly ok: false; readonly stop: VerificationStop };

/**
 * Explicit gate for `sui:pay` payment request URIs (`PAY-13`, `EXP-07`, `WAL-07`):
 * remains `false` until live Sui wallet testing confirms where `sui:pay` lands funds.
 */
export const SUI_PAY_URI_VERIFIED = false as const;

export interface PipelineOptions {
  /**
   * Pipeline mode (`SPEC.md` §3.1):
   * - `'checkout'` (default): blocks payment controls when `!decoded.payable` (unknown must-understand terms `0x80..0xff`).
   * - `'explorer'`: allows read-only inspection & forward recovery even when unknown must-understand terms are present (Receive QR stays suppressed).
   */
  readonly mode?: 'checkout' | 'explorer';
  /** Base API URL (omit or pass `null` for offline/mirror mode — ZERO zkpay calls made, `TEST-04`). */
  readonly apiBaseUrl?: string | null;
  /** Override RPC URLs (used in tests and custom RPC picker). */
  readonly rpcOverrideUrls?: readonly string[];
  /** Custom `fetch` (for testing blocked endpoints, mismatches, and fail-open risk warnings). */
  readonly fetchFn?: typeof fetch;
  /** Optional injected reader override (for unit & local simulation tests). */
  readonly readerOverride?: unknown;
  /** Optional second reader override for independent factory `depositAddress` cross-check. */
  readonly crossCheckReaderOverride?: unknown;
  /** Explicit override for the `sui:pay` URI gate (defaults to `SUI_PAY_URI_VERIFIED`). */
  readonly suiPayUriVerified?: boolean;
}

function bytesToHex(bytes: Uint8Array): Hex {
  let out = '0x';
  for (const b of bytes) {
    out += b.toString(16).padStart(2, '0');
  }
  return out as Hex;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/i, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

async function readFactoryDepositAddress(
  reader: Eip155Reader,
  factoryAddress: Address,
  destinationAddress: Address,
  digest32Hex: Hex,
): Promise<
  | { readonly kind: 'ok'; readonly bytes: Uint8Array }
  | { readonly kind: 'not_deployed' }
  | { readonly kind: 'rpc_error' }
> {
  try {
    const code = await reader.getCode(factoryAddress);
    if (code.length === 0) return { kind: 'not_deployed' };

    const calldata = encodeFunctionData({
      abi: DEPOSIT_ADDRESS_VIEW_ABI,
      functionName: 'depositAddress',
      args: [destinationAddress, digest32Hex],
    });
    const raw = await reader.call({
      to: factoryAddress,
      data: hexToBytes(calldata),
    });
    const decodedAddr = decodeFunctionResult({
      abi: DEPOSIT_ADDRESS_VIEW_ABI,
      functionName: 'depositAddress',
      data: bytesToHex(raw),
    });
    return { kind: 'ok', bytes: hexToBytes(decodedAddr) };
  } catch {
    return { kind: 'rpc_error' };
  }
}

/**
 * Reports an address mismatch incident with ONLY `{ family, network, source }` — NEVER id,
 * digest, or address (`PAY-02`, `API-10`).
 */
async function reportAddressMismatch(
  apiBaseUrl: string | null | undefined,
  fetchFn: typeof fetch,
  payload: { readonly family: string; readonly network: string; readonly source: 'factory' | 'api' },
): Promise<void> {
  if (apiBaseUrl === undefined || apiBaseUrl === null || apiBaseUrl.length === 0) return;
  try {
    await fetchFn(`${apiBaseUrl.replace(/\/$/, '')}/v2/incidents/address-mismatch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-fatal incident report
  }
}

/**
 * Runs the full local-first decode -> anchor check -> derive -> independent cross-check ->
 * non-blocking destination & risk check pipeline (`PAY-02`, `PAY-03`, `PAY-05`, `PAY-15`).
 *
 * Works 100% offline from zkpay when `apiBaseUrl` is omitted or unreachable (`D-01`, `D-72`).
 */
export async function runPaymentPipeline(
  rawIdText: string,
  options: PipelineOptions = {},
): Promise<PaymentPipelineResult> {
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const mode = options.mode ?? 'checkout';
  const trimmed = rawIdText.trim();

  // 1. Local canonical decode (`SPEC.md` T1..T7 in exact spec order, <10 ms, zero network)
  let decoded: DecodedId;
  try {
    decoded = decodeId(trimmed);
  } catch (err: unknown) {
    if (err instanceof IdError) {
      if (err.code === 'ID_TEXT_CASE') {
        return { ok: false, stop: { kind: 'mixed_case' } };
      }
      return {
        ok: false,
        stop: {
          kind: 'damaged',
          message: err.message,
          code: err.code,
          ...(err.rule !== undefined ? { rule: err.rule } : {}),
        },
      };
    }
    return {
      ok: false,
      stop: { kind: 'damaged', message: err instanceof Error ? err.message : String(err) },
    };
  }

  // Must-understand unknown terms (`0x80..0xff`, `!decoded.payable`) block checkout payment
  // controls, but NEVER block explorer inspection or recovery (`SPEC.md` §3.1).
  const mustUnderstandUnknown = decoded.unknownTerms.filter((t) => t.mustUnderstand);
  if (mode === 'checkout' && (!decoded.payable || mustUnderstandUnknown.length > 0)) {
    return {
      ok: false,
      stop: {
        kind: 'unknown_term',
        decoded,
        tags: mustUnderstandUnknown.map((t) => t.tag),
      },
    };
  }

  // Unsupported family or scheme
  const familyName = decoded.familyName;
  const adapter = familyName !== undefined ? PAY_ADAPTERS.getByFamily(familyName) : undefined;
  if (familyName === undefined || adapter === undefined || !adapter.schemes.includes(decoded.fields.scheme)) {
    return {
      ok: false,
      stop: {
        kind: 'unsupported',
        decoded,
        reason: `Unsupported scheme ${familyName ?? String(decoded.fields.family)}/${String(decoded.fields.scheme)}`,
      },
    };
  }

  const display = resolvePaymentDisplay(decoded);
  const rpcUrls = getRpcUrlsForNetwork(display.caip2, options.rpcOverrideUrls);
  const primaryRpcUrl = rpcUrls[0];
  const secondaryRpcUrl = rpcUrls[1] ?? rpcUrls[0];
  const hostLabel = (url: string | undefined): string => {
    if (url === undefined) return display.networkName;
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  };

  const primaryReader =
    options.readerOverride ??
    (rpcUrls.length > 0 ? createReaderForFamily(familyName, rpcUrls) : undefined);
  const canUseSecondaryUrl =
    secondaryRpcUrl !== undefined &&
    (familyName !== 'sui' || secondaryRpcUrl.toLowerCase().includes('graphql'));
  const secondaryReader =
    options.crossCheckReaderOverride ??
    (options.readerOverride !== undefined
      ? options.readerOverride
      : canUseSecondaryUrl
        ? createReaderForFamily(familyName, secondaryRpcUrl)
        : primaryReader);

  // 2. Anchor check (offline on eip155; chain read on solana/sui)
  const anchorRes = await adapter.checkAnchor(
    decoded,
    primaryReader !== undefined ? { reader: primaryReader } : undefined,
  );

  if (anchorRes.status === 'unsupported') {
    return {
      ok: false,
      stop: { kind: 'anchor_failed', decoded, reason: anchorRes.reason },
    };
  }
  if (anchorRes.status === 'unchecked') {
    return {
      ok: false,
      stop: {
        kind: 'rpc_unreachable',
        decoded,
        display,
        reason: anchorRes.reason,
      },
    };
  }

  // Independent second-RPC anchor disagreement check for chain-read families (solana/sui, `TEST-07`)
  if (
    decoded.familyName !== 'eip155' &&
    (options.crossCheckReaderOverride !== undefined ||
      (primaryRpcUrl !== undefined && secondaryRpcUrl !== undefined && secondaryRpcUrl !== primaryRpcUrl)) &&
    secondaryReader !== undefined &&
    secondaryReader !== primaryReader
  ) {
    const secondAnchor = await adapter.checkAnchor(decoded, { reader: secondaryReader });
    if (secondAnchor.status === 'unsupported') {
      const h1 = hostLabel(primaryRpcUrl);
      const h2 = hostLabel(secondaryRpcUrl);
      return {
        ok: false,
        stop: {
          kind: 'mismatch',
          decoded,
          source: `${h1} and ${h2} (${display.networkName})`,
          derivedAddress: 'verified',
          conflictingAddress: secondAnchor.reason,
          hosts: [h1, h2],
        },
      };
    }
  }

  const verifiedAnchor = anchorRes.anchor;

  // 3. Local deposit address derivation
  const deposit = await adapter.deriveDeposit(decoded, verifiedAnchor);
  const destinationFormatted = adapter.formatAddress(
    decoded.fields.destination,
    decoded.fields.networkRef,
  );
  const destinationCaseSensitive = familyName === 'solana';
  const idDigestBytes = digest(decoded.payload);
  const idDigestHex = digestHex(decoded.payload);
  const ref = paymentRef(idDigestBytes);

  // 4. Independent cross-check + optional API payment fetch + non-blocking risk & destination checks
  const agreeingSources: string[] = [];

  const factoryCrossCheckPromise: Promise<{
    readonly ok: boolean;
    readonly rpcFailed?: boolean;
    readonly mismatch?: string;
    readonly agreed?: boolean;
  }> = (async () => {
    if (decoded.familyName !== 'eip155') return { ok: true };
    if (secondaryReader === undefined) return { ok: false, rpcFailed: true };
    const factoryAddr = adapter.formatAddress(
      verifiedAnchor.anchor,
      decoded.fields.networkRef,
    ) as Address;
    const destAddr = destinationFormatted as Address;
    const onChain = await readFactoryDepositAddress(
      secondaryReader as Eip155Reader,
      factoryAddr,
      destAddr,
      `0x${idDigestHex}`,
    );
    if (onChain.kind === 'rpc_error') return { ok: false, rpcFailed: true };
    if (onChain.kind === 'not_deployed') return { ok: false, rpcFailed: false };
    if (!bytesEqual(onChain.bytes, deposit.raw)) {
      return {
        ok: false,
        mismatch: adapter.formatAddress(onChain.bytes, decoded.fields.networkRef),
      };
    }
    return { ok: true, agreed: true };
  })();

  const apiReadPromise: Promise<{
    readonly payment: Payment | null;
    readonly degraded: boolean;
    readonly mismatch?: string;
    readonly agreed?: boolean;
  }> = (async () => {
    const base = options.apiBaseUrl;
    if (base === undefined || base === null || base.length === 0) {
      return { payment: null, degraded: false };
    }
    try {
      const res = await fetchFn(`${base.replace(/\/$/, '')}/v2/payments/${encodeURIComponent(trimmed.toLowerCase())}`, {
        headers: { accept: 'application/json' },
      });
      if (res.status === 404) {
        return { payment: null, degraded: false };
      }
      if (!res.ok) {
        return { payment: null, degraded: true };
      }
      const p = (await res.json()) as Payment;
      if (typeof p.digest === 'string' && p.digest.toLowerCase() !== idDigestHex) {
        return {
          payment: p,
          degraded: false,
          mismatch: typeof p.deposit_address === 'string' ? p.deposit_address : '<digest mismatch>',
        };
      }
      let apiAddrRaw: Uint8Array;
      try {
        apiAddrRaw = adapter.parseAddress(p.deposit_address);
      } catch {
        return {
          payment: p,
          degraded: false,
          mismatch: typeof p.deposit_address === 'string' ? p.deposit_address : '<invalid address>',
        };
      }
      if (!bytesEqual(apiAddrRaw, deposit.raw)) {
        return { payment: p, degraded: false, mismatch: p.deposit_address };
      }
      return { payment: p, degraded: false, agreed: true };
    } catch {
      return { payment: null, degraded: true };
    }
  })();

  const riskPromise: Promise<RiskWarning> = (async () => {
    const base = options.apiBaseUrl;
    if (base === undefined || base === null || base.length === 0) {
      return { flagged: false };
    }
    try {
      const url = `${base.replace(/\/$/, '')}/v2/risk/destination?family=${encodeURIComponent(familyName)}&address=${encodeURIComponent(destinationFormatted)}`;
      const res = await fetchFn(url, { headers: { accept: 'application/json' } });
      if (!res.ok) return { flagged: false };
      const body = (await res.json()) as { flagged?: boolean; reason?: string };
      return {
        flagged: body.flagged === true,
        ...(body.reason !== undefined ? { reason: body.reason } : {}),
      };
    } catch {
      // Fail-open per D-160
      return { flagged: false };
    }
  })();

  const destCheckPromise: Promise<DestinationCheck> =
    primaryReader !== undefined
      ? adapter
          .checkDestination(decoded.fields.destination, decoded.fields.networkRef, primaryReader)
          .catch((): DestinationCheck => ({ status: 'unchecked', reason: 'reader-failed' }))
      : Promise.resolve({ status: 'unchecked', reason: 'no-check-for-family' });

  const balancesPromise: Promise<{ readonly balances: readonly Balance[]; readonly failed: boolean }> =
    primaryReader !== undefined
      ? adapter
          .readBalances(deposit, [display.assetRef], primaryReader)
          .then((balances: readonly Balance[]) => ({ balances, failed: false }))
          .catch(() => ({ balances: [], failed: true }))
      : Promise.resolve({ balances: [], failed: true });

  const [factoryRes, apiRes, risk, destinationCheck, balRes] = await Promise.all([
    factoryCrossCheckPromise,
    apiReadPromise,
    riskPromise,
    destCheckPromise,
    balancesPromise,
  ]);

  if (factoryRes.mismatch !== undefined) {
    await reportAddressMismatch(options.apiBaseUrl, fetchFn, {
      family: familyName,
      network: display.caip2,
      source: 'factory',
    });
    const h1 = hostLabel(primaryRpcUrl);
    const h2 = hostLabel(secondaryRpcUrl);
    const hosts = h1 === h2 ? [h1] : [h1, h2];
    const sourceLabel =
      secondaryRpcUrl !== undefined && primaryRpcUrl !== undefined && secondaryRpcUrl !== primaryRpcUrl
        ? `the ${display.networkName} network (${h1} vs ${h2})`
        : `the ${display.networkName} network (${h2})`;
    return {
      ok: false,
      stop: {
        kind: 'mismatch',
        decoded,
        source: sourceLabel,
        derivedAddress: deposit.address,
        conflictingAddress: factoryRes.mismatch,
        hosts,
      },
    };
  }

  if (apiRes.mismatch !== undefined) {
    await reportAddressMismatch(options.apiBaseUrl, fetchFn, {
      family: familyName,
      network: display.caip2,
      source: 'api',
    });
    return {
      ok: false,
      stop: {
        kind: 'mismatch',
        decoded,
        source: 'zkpay',
        derivedAddress: deposit.address,
        conflictingAddress: apiRes.mismatch,
      },
    };
  }

  if (factoryRes.agreed === true) agreeingSources.push(display.networkName);
  if (apiRes.agreed === true) agreeingSources.push('zkpay');
  const apiPayment: Payment | null = apiRes.payment;
  const apiDegraded = apiRes.degraded;
  const rpcDegraded =
    balRes.failed ||
    (decoded.familyName === 'eip155' &&
      factoryRes.rpcFailed === true &&
      destinationCheck.status === 'unchecked' &&
      destinationCheck.reason === 'reader-failed');

  let crossCheck: CrossCheckState;
  if (agreeingSources.length > 0) {
    crossCheck = { kind: 'checked', sources: agreeingSources };
  } else if (decoded.familyName === 'eip155') {
    crossCheck = {
      kind: 'unchecked',
      reason: `Not cross-checked yet: computed on this device only, because the ${display.networkName} network and zkpay can't be reached. Show the address anyway?`,
    };
  } else {
    crossCheck = { kind: 'computed_here' };
  }

  // 5. Build chain-native payment request and enforce per-family QR gates (`D-24`, `PAY-13`, `D-91`)
  const rawPaymentRequest = adapter.paymentRequest(decoded, deposit);
  let paymentRequest: PaymentRequest = rawPaymentRequest;
  if (decoded.familyName === 'sui') {
    const suiUriAllowed = options.suiPayUriVerified ?? SUI_PAY_URI_VERIFIED;
    if (!suiUriAllowed) {
      paymentRequest = { kind: 'address', address: deposit.address };
    } else if (rawPaymentRequest.kind === 'uri') {
      const hasForbiddenRegistryParam = /[?&]registry=/i.test(rawPaymentRequest.uri);
      if (hasForbiddenRegistryParam || rawPaymentRequest.address !== deposit.address) {
        paymentRequest = { kind: 'address', address: deposit.address };
      }
    }
  } else if (rawPaymentRequest.address !== deposit.address) {
    paymentRequest = { kind: 'address', address: deposit.address };
  }

  return {
    ok: true,
    id: trimmed.toLowerCase(),
    decoded,
    digestHex: idDigestHex,
    paymentRef: ref,
    display,
    destinationFormatted,
    destinationCaseSensitive,
    anchor: verifiedAnchor,
    deposit,
    paymentRequest,
    crossCheck,
    destinationCheck,
    risk,
    apiPayment,
    apiDegraded,
    rpcDegraded,
    activeRpcUrl: primaryRpcUrl,
    balances: balRes.balances,
  };
}
