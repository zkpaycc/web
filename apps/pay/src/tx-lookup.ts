import { SUI_NATIVE_COIN_TYPE } from '@zkpay/family-sui';
import type { Network } from '@zkpay/registry';
import { PAY_REGISTRY, getRpcUrlsForNetwork } from './rpc.ts';

export type TxLookupFamily = 'eip155' | 'solana' | 'sui';

export type TxLookupStatus =
  | 'matched'
  | 'pending'
  | 'failed'
  | 'wrong_network'
  | 'wrong_asset'
  | 'wrong_address'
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
  readonly paymentId?: string;
  readonly paymentRef?: string;
  readonly status?: string;
  readonly match?: string;
}

export interface TxLookupResult {
  readonly status: TxLookupStatus;
  readonly txHash: string;
  readonly family: TxLookupFamily | 'unknown';
  readonly foundNetworkCaip2?: string;
  readonly foundNetworkName?: string;
  readonly confirmations?: number;
  readonly confirmationsRequired?: number;
  readonly actualRecipient?: string;
  readonly actualAsset?: string;
  readonly explorerTxUrl?: string;
  readonly headline: string;
  readonly explanation: string;
  readonly recoveryHint?: string;
  readonly apiEnrichment?: TxLookupApiEnrichment;
  readonly rpcReachable: boolean;
}

export interface TxLookupOptions {
  readonly expected?: TxLookupExpectedContext;
  readonly apiBaseUrl?: string | null;
  readonly rpcOverrideUrls?: readonly string[] | Readonly<Record<string, readonly string[]>>;
  readonly fetchFn?: typeof fetch;
}

const EVM_TX_RE = /^0x[0-9a-fA-F]{64}$/;
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]+$/;
const ERC20_TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

export function classifyTxHash(raw: string): TxLookupFamily | null {
  const trimmed = raw.trim();
  if (EVM_TX_RE.test(trimmed)) return 'eip155';
  if (BASE58_RE.test(trimmed) && trimmed.length >= 86 && trimmed.length <= 90) return 'solana';
  if (BASE58_RE.test(trimmed) && trimmed.length >= 43 && trimmed.length <= 44) return 'sui';
  return null;
}

function shortAddr(addr: string): string {
  return addr.length > 14 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr;
}

function explorerTxUrlFor(network: Network, txHash: string): string | undefined {
  const first = network.explorers[0];
  return `${first.base}${first.tx.replace('{hash}', txHash)}`;
}

function resolveNetworkRpcs(
  caip2: string,
  expectedCaip2: string | undefined,
  override: TxLookupOptions['rpcOverrideUrls'],
): string[] {
  if (override !== undefined) {
    if (Array.isArray(override)) {
      const list = override as readonly string[];
      if (caip2 === expectedCaip2) return [...list];
    } else {
      const byNet = (override as Readonly<Record<string, readonly string[]>>)[caip2];
      if (byNet !== undefined && byNet.length > 0) return [...byNet];
    }
  }
  return getRpcUrlsForNetwork(caip2);
}

function orderedNetworksForFamily(
  family: TxLookupFamily,
  expected?: TxLookupExpectedContext,
): Network[] {
  const all = PAY_REGISTRY.listNetworks().filter((n) => n.family === family);
  if (expected === undefined || expected.family !== family) {
    return all.sort((a, b) => Number(a.testnet) - Number(b.testnet));
  }
  return all.sort((a, b) => {
    if (a.caip2 === expected.caip2) return -1;
    if (b.caip2 === expected.caip2) return 1;
    const aSameClass = a.testnet === expected.testnet ? 0 : 1;
    const bSameClass = b.testnet === expected.testnet ? 0 : 1;
    return aSameClass - bSameClass;
  });
}

async function postJsonRpc(
  url: string,
  method: string,
  params: readonly unknown[],
  fetchFn: typeof fetch,
): Promise<{ readonly ok: true; readonly result: unknown } | { readonly ok: false }> {
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    if (!res.ok) return { ok: false };
    const parsed = (await res.json()) as { result?: unknown; error?: unknown };
    if (parsed.error !== undefined) return { ok: false };
    return { ok: true, result: parsed.result };
  } catch {
    return { ok: false };
  }
}

async function fetchHostedTransferEnrichment(
  apiBaseUrl: string | null | undefined,
  caip2: string | undefined,
  txHash: string,
  fetchFn: typeof fetch,
): Promise<TxLookupApiEnrichment | undefined> {
  if (apiBaseUrl === undefined || apiBaseUrl === null || apiBaseUrl.length === 0) {
    return undefined;
  }
  try {
    const base = apiBaseUrl.replace(/\/+$/, '');
    const qs = new URLSearchParams({ tx_hash: txHash });
    if (caip2 !== undefined) qs.set('network', caip2);
    const res = await fetchFn(`${base}/v2/transfers?${qs.toString()}`, {
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return undefined;
    const body = (await res.json()) as {
      items?: Array<{
        payment_id?: string;
        payment_ref?: string;
        payment_status?: string;
        status?: string;
        match?: string;
      }>;
      payment_id?: string;
      payment_ref?: string;
      payment_status?: string;
      status?: string;
      match?: string;
    };
    const item = Array.isArray(body.items) ? body.items[0] : body;
    if (item === undefined) return undefined;
    const paymentId = typeof item.payment_id === 'string' ? item.payment_id : undefined;
    const paymentRef = typeof item.payment_ref === 'string' ? item.payment_ref : undefined;
    const status =
      typeof item.payment_status === 'string'
        ? item.payment_status
        : typeof item.status === 'string'
          ? item.status
          : undefined;
    const match = typeof item.match === 'string' ? item.match : undefined;
    if (paymentId === undefined && paymentRef === undefined && status === undefined) {
      return undefined;
    }
    return {
      ...(paymentId !== undefined ? { paymentId } : {}),
      ...(paymentRef !== undefined ? { paymentRef } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(match !== undefined ? { match } : {}),
    };
  } catch {
    return undefined;
  }
}

function buildWrongNetworkCopy(
  foundNetworkName: string,
  expected: TxLookupExpectedContext,
): { readonly headline: string; readonly explanation: string; readonly recoveryHint: string } {
  return {
    headline: `Sent on ${foundNetworkName} instead of ${expected.networkName}`,
    explanation: `We found this payment on ${foundNetworkName} instead of ${expected.networkName}. It's held at the payment address and can only go to ${shortAddr(expected.destinationAddress)} on ${foundNetworkName}. zkpay doesn't send it on. Contact the seller: they can send it on themselves if they control that address on ${foundNetworkName}.`,
    recoveryHint:
      'Open the read-only record so the recipient can inspect balances and forward from the Recovery Forward Tool.',
  };
}

function formatPendingExplanation(
  network: Network,
  confirmations: number | undefined,
): { readonly explanation: string; readonly required?: number } {
  if (network.finality.kind === 'depth' && typeof network.finality.value === 'number') {
    const req = network.finality.value;
    const cur = confirmations ?? 0;
    return {
      explanation: `Pending on ${network.name}, ${String(cur)} of ${String(req)} confirmations.`,
      required: req,
    };
  }
  return {
    explanation: `Pending on ${network.name}, confirming.`,
  };
}

interface EvmTxRpc {
  readonly to?: string | null;
  readonly value?: string;
  readonly blockNumber?: string | null;
}

interface EvmReceiptRpc {
  readonly status?: string | null;
  readonly blockNumber?: string | null;
  readonly logs?: ReadonlyArray<{
    readonly address?: string;
    readonly topics?: readonly string[];
    readonly data?: string;
  }>;
}

async function inspectEvmNetwork(
  network: Network,
  txHash: string,
  rpcUrls: readonly string[],
  expected: TxLookupExpectedContext | undefined,
  fetchFn: typeof fetch,
): Promise<{ readonly rpcOk: boolean; readonly result?: TxLookupResult }> {
  for (const url of rpcUrls) {
    const txRes = await postJsonRpc(
      url,
      'eth_getTransactionByHash',
      [txHash],
      fetchFn,
    );
    if (!txRes.ok) continue;
    const tx = (txRes.result as EvmTxRpc | null | undefined) ?? null;
    if (tx === null) return { rpcOk: true };

    const [receiptRes, blockRes] = await Promise.all([
      postJsonRpc(url, 'eth_getTransactionReceipt', [txHash], fetchFn),
      postJsonRpc(url, 'eth_blockNumber', [], fetchFn),
    ]);
    const receipt = receiptRes.ok ? ((receiptRes.result as EvmReceiptRpc | null | undefined) ?? null) : null;
    const explorerTxUrl = explorerTxUrlFor(network, txHash);

    if (receipt === null) {
      const pending = formatPendingExplanation(network, 0);
      return {
        rpcOk: true,
        result: {
          status: 'pending',
          txHash,
          family: 'eip155',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          confirmations: 0,
          ...(pending.required !== undefined ? { confirmationsRequired: pending.required } : {}),
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: `Pending on ${network.name}`,
          explanation: pending.explanation,
          rpcReachable: true,
        },
      };
    }

    if (receipt.status === '0x0' || receipt.status === '0x00') {
      return {
        rpcOk: true,
        result: {
          status: 'failed',
          txHash,
          family: 'eip155',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: 'Transaction failed on chain',
          explanation:
            "This transaction failed on the network. Your money didn't leave your wallet, apart from the network fee.",
          rpcReachable: true,
        },
      };
    }

    let confirmations: number | undefined;
    if (
      typeof receipt.blockNumber === 'string' &&
      blockRes.ok &&
      typeof blockRes.result === 'string'
    ) {
      const txBlk = Number.parseInt(receipt.blockNumber, 16);
      const headBlk = Number.parseInt(blockRes.result, 16);
      if (Number.isFinite(txBlk) && Number.isFinite(headBlk) && headBlk >= txBlk) {
        confirmations = headBlk - txBlk + 1;
      }
    }

    const transfers: Array<{ readonly to: string; readonly contract: string | null }> = [];
    const txVal = typeof tx.value === 'string' ? BigInt(tx.value) : 0n;
    if (typeof tx.to === 'string' && tx.to.length === 42 && txVal > 0n) {
      transfers.push({ to: tx.to.toLowerCase(), contract: null });
    }
    for (const log of receipt.logs ?? []) {
      const topics = log.topics ?? [];
      if (
        topics.length >= 3 &&
        (topics[0] ?? '').toLowerCase() === ERC20_TRANSFER_TOPIC &&
        typeof log.address === 'string'
      ) {
        const toTopic = topics[2] ?? '';
        if (toTopic.length >= 42) {
          transfers.push({
            to: `0x${toTopic.slice(-40).toLowerCase()}`,
            contract: log.address.toLowerCase(),
          });
        }
      }
    }

    const depthRequired =
      network.finality.kind === 'depth' && typeof network.finality.value === 'number'
        ? network.finality.value
        : undefined;
    const isDepthPending =
      depthRequired !== undefined && confirmations !== undefined && confirmations < depthRequired;

    if (expected === undefined) {
      const first = transfers[0];
      return {
        rpcOk: true,
        result: {
          status: isDepthPending ? 'pending' : 'matched',
          txHash,
          family: 'eip155',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(confirmations !== undefined ? { confirmations } : {}),
          ...(depthRequired !== undefined ? { confirmationsRequired: depthRequired } : {}),
          ...(first !== undefined ? { actualRecipient: first.to } : {}),
          ...(first?.contract !== null && first?.contract !== undefined
            ? { actualAsset: first.contract }
            : {}),
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: isDepthPending
            ? `Pending on ${network.name}`
            : `Confirmed on ${network.name}`,
          explanation: isDepthPending
            ? formatPendingExplanation(network, confirmations).explanation
            : `Confirmed transaction found on ${network.name}.`,
          rpcReachable: true,
        },
      };
    }

    const depositLower = expected.depositAddress.toLowerCase();
    const toDeposit = transfers.filter((t) => t.to === depositLower);

    if (toDeposit.length === 0) {
      const actual = transfers[0]?.to ?? (typeof tx.to === 'string' ? tx.to : undefined);
      return {
        rpcOk: true,
        result: {
          status: 'wrong_address',
          txHash,
          family: 'eip155',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(actual !== undefined ? { actualRecipient: actual } : {}),
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: 'Sent to a different address',
          explanation:
            actual !== undefined
              ? `This went to ${shortAddr(actual)}, not the payment address. zkpay can't move it.`
              : "This transaction did not send funds to the payment address. zkpay can't move it.",
          rpcReachable: true,
        },
      };
    }

    if (network.caip2 !== expected.caip2) {
      const wn = buildWrongNetworkCopy(network.name, expected);
      return {
        rpcOk: true,
        result: {
          status: 'wrong_network',
          txHash,
          family: 'eip155',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          actualRecipient: expected.depositAddress,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: wn.headline,
          explanation: wn.explanation,
          recoveryHint: wn.recoveryHint,
          rpcReachable: true,
        },
      };
    }

    const expectedContract = expected.expectedAssetContract?.toLowerCase() ?? null;
    const assetMatch = toDeposit.some((t) => t.contract === expectedContract);
    if (!assetMatch) {
      const actualContract = toDeposit[0]?.contract ?? 'native';
      return {
        rpcOk: true,
        result: {
          status: 'wrong_asset',
          txHash,
          family: 'eip155',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          actualRecipient: expected.depositAddress,
          actualAsset: actualContract,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: 'Different asset received',
          explanation: `We found a transfer of a different asset (${actualContract === 'native' ? 'native coin' : shortAddr(actualContract)}) instead of ${expected.expectedSymbol} on ${network.name}. It still goes only to the recipient, and they decide how to credit it.`,
          recoveryHint: 'Inspect the payment record to verify balances or share the payment ref with the seller.',
          rpcReachable: true,
        },
      };
    }

    if (isDepthPending) {
      const pending = formatPendingExplanation(network, confirmations);
      return {
        rpcOk: true,
        result: {
          status: 'pending',
          txHash,
          family: 'eip155',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(confirmations !== undefined ? { confirmations } : {}),
          ...(pending.required !== undefined ? { confirmationsRequired: pending.required } : {}),
          actualRecipient: expected.depositAddress,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: `Pending on ${network.name}`,
          explanation: pending.explanation,
          rpcReachable: true,
        },
      };
    }

    return {
      rpcOk: true,
      result: {
        status: 'matched',
        txHash,
        family: 'eip155',
        foundNetworkCaip2: network.caip2,
        foundNetworkName: network.name,
        ...(confirmations !== undefined ? { confirmations } : {}),
        actualRecipient: expected.depositAddress,
        ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
        headline: `Confirmed on ${network.name}`,
        explanation: `Your ${expected.expectedSymbol} transfer reached the payment address on ${network.name} and can only move to the recipient.`,
        rpcReachable: true,
      },
    };
  }
  return { rpcOk: false };
}

interface SolanaSigStatusRpc {
  readonly value?: ReadonlyArray<{
    readonly err?: unknown;
    readonly confirmationStatus?: string | null;
  } | null>;
}

interface SolanaTxRpc {
  readonly meta?: {
    readonly err?: unknown;
    readonly preBalances?: readonly number[];
    readonly postBalances?: readonly number[];
    readonly preTokenBalances?: ReadonlyArray<{
      readonly accountIndex?: number;
      readonly mint?: string;
      readonly owner?: string;
      readonly uiTokenAmount?: { readonly amount?: string };
    }>;
    readonly postTokenBalances?: ReadonlyArray<{
      readonly accountIndex?: number;
      readonly mint?: string;
      readonly owner?: string;
      readonly uiTokenAmount?: { readonly amount?: string };
    }>;
  } | null;
  readonly transaction?: {
    readonly message?: {
      readonly accountKeys?: ReadonlyArray<string | { readonly pubkey?: string }>;
    };
  };
}

async function inspectSolanaNetwork(
  network: Network,
  txHash: string,
  rpcUrls: readonly string[],
  expected: TxLookupExpectedContext | undefined,
  fetchFn: typeof fetch,
): Promise<{ readonly rpcOk: boolean; readonly result?: TxLookupResult }> {
  for (const url of rpcUrls) {
    const statusRes = await postJsonRpc(
      url,
      'getSignatureStatuses',
      [[txHash], { searchTransactionHistory: true }],
      fetchFn,
    );
    const txRes = await postJsonRpc(
      url,
      'getTransaction',
      [txHash, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }],
      fetchFn,
    );
    if (!statusRes.ok && !txRes.ok) continue;

    const statusPayload = statusRes.ok
      ? ((statusRes.result as SolanaSigStatusRpc | null | undefined) ?? null)
      : null;
    const sigStatus = statusPayload?.value?.[0] ?? null;
    const tx = txRes.ok ? ((txRes.result as SolanaTxRpc | null | undefined) ?? null) : null;
    if (sigStatus === null && tx === null) return { rpcOk: true };

    const explorerTxUrl = explorerTxUrlFor(network, txHash);
    const txErr = sigStatus?.err ?? tx?.meta?.err ?? null;
    if (txErr !== null) {
      return {
        rpcOk: true,
        result: {
          status: 'failed',
          txHash,
          family: 'solana',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: 'Transaction failed on chain',
          explanation:
            "This transaction failed on the network. Your money didn't leave your wallet, apart from the network fee.",
          rpcReachable: true,
        },
      };
    }

    const confirmationStatus = sigStatus?.confirmationStatus ?? 'finalized';
    const isPending =
      confirmationStatus === 'processed' || confirmationStatus === 'confirmed';

    const accountKeys = (tx?.transaction?.message?.accountKeys ?? []).map((k) =>
      typeof k === 'string' ? k : (k.pubkey ?? ''),
    );
    const credited: Array<{ readonly to: string; readonly mint: string | null }> = [];
    const preBals = tx?.meta?.preBalances ?? [];
    const postBals = tx?.meta?.postBalances ?? [];
    for (let i = 0; i < accountKeys.length; i += 1) {
      const addr = accountKeys[i];
      const delta = (postBals[i] ?? 0) - (preBals[i] ?? 0);
      if (addr !== undefined && addr.length > 0 && delta > 0) {
        credited.push({ to: addr, mint: null });
      }
    }
    const preTokMap = new Map<string, bigint>();
    for (const tb of tx?.meta?.preTokenBalances ?? []) {
      const key = `${String(tb.accountIndex ?? -1)}:${tb.mint ?? ''}`;
      preTokMap.set(key, BigInt(tb.uiTokenAmount?.amount ?? '0'));
    }
    for (const tb of tx?.meta?.postTokenBalances ?? []) {
      const key = `${String(tb.accountIndex ?? -1)}:${tb.mint ?? ''}`;
      const preAmt = preTokMap.get(key) ?? 0n;
      const postAmt = BigInt(tb.uiTokenAmount?.amount ?? '0');
      if (postAmt > preAmt && tb.mint !== undefined) {
        const accountAddr =
          tb.accountIndex !== undefined ? accountKeys[tb.accountIndex] : undefined;
        if (tb.owner !== undefined) credited.push({ to: tb.owner, mint: tb.mint });
        if (accountAddr !== undefined) credited.push({ to: accountAddr, mint: tb.mint });
      }
    }

    if (expected === undefined) {
      return {
        rpcOk: true,
        result: {
          status: isPending ? 'pending' : 'matched',
          txHash,
          family: 'solana',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: isPending ? `Pending on ${network.name}` : `Confirmed on ${network.name}`,
          explanation: isPending
            ? `Pending on ${network.name}, confirming.`
            : `Confirmed Solana transaction found on ${network.name}.`,
          rpcReachable: true,
        },
      };
    }

    if (tx === null && isPending) {
      return {
        rpcOk: true,
        result: {
          status: 'pending',
          txHash,
          family: 'solana',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: `Pending on ${network.name}`,
          explanation: `Pending on ${network.name}, confirming.`,
          rpcReachable: true,
        },
      };
    }

    const toDeposit = credited.filter(
      (c) =>
        c.to === expected.depositAddress ||
        (expected.depositAta !== undefined && c.to === expected.depositAta),
    );

    if (toDeposit.length === 0) {
      const actual = credited[0]?.to;
      return {
        rpcOk: true,
        result: {
          status: 'wrong_address',
          txHash,
          family: 'solana',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(actual !== undefined ? { actualRecipient: actual } : {}),
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: 'Sent to a different address',
          explanation:
            actual !== undefined
              ? `This went to ${shortAddr(actual)}, not the payment address. zkpay can't move it.`
              : "This transaction did not credit the payment address. zkpay can't move it.",
          rpcReachable: true,
        },
      };
    }

    if (network.caip2 !== expected.caip2) {
      const wn = buildWrongNetworkCopy(network.name, expected);
      return {
        rpcOk: true,
        result: {
          status: 'wrong_network',
          txHash,
          family: 'solana',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          actualRecipient: expected.depositAddress,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: wn.headline,
          explanation: wn.explanation,
          recoveryHint: wn.recoveryHint,
          rpcReachable: true,
        },
      };
    }

    const expectedMint = expected.expectedAssetContract ?? null;
    const assetMatch = toDeposit.some((c) => c.mint === expectedMint);
    if (!assetMatch) {
      const actualMint = toDeposit[0]?.mint ?? 'SOL';
      return {
        rpcOk: true,
        result: {
          status: 'wrong_asset',
          txHash,
          family: 'solana',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          actualRecipient: expected.depositAddress,
          actualAsset: actualMint,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: 'Different asset received',
          explanation: `We received a different asset (${actualMint === 'SOL' ? 'SOL' : shortAddr(actualMint)}) instead of ${expected.expectedSymbol} on ${network.name}. It still goes only to the recipient.`,
          recoveryHint: 'Inspect the payment record to check balances or share the payment ref with the seller.',
          rpcReachable: true,
        },
      };
    }

    return {
      rpcOk: true,
      result: {
        status: isPending ? 'pending' : 'matched',
        txHash,
        family: 'solana',
        foundNetworkCaip2: network.caip2,
        foundNetworkName: network.name,
        actualRecipient: expected.depositAddress,
        ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
        headline: isPending ? `Pending on ${network.name}` : `Confirmed on ${network.name}`,
        explanation: isPending
          ? `Pending on ${network.name}, confirming.`
          : `Your ${expected.expectedSymbol} transfer reached the payment address on ${network.name} and can only move to the recipient.`,
        rpcReachable: true,
      },
    };
  }
  return { rpcOk: false };
}

interface NormalizedSuiTx {
  readonly failed: boolean;
  readonly checkpointed: boolean;
  readonly credits: ReadonlyArray<{ readonly owner: string; readonly coinType: string }>;
}

function normalizeSuiCoinType(raw: string): string {
  const parts = raw.split('::');
  if (parts.length < 3 || parts[0] === undefined) return raw;
  const addrHex = parts[0].replace(/^0x/i, '').toLowerCase().padStart(64, '0');
  return `0x${addrHex}::${parts.slice(1).join('::')}`;
}

function normalizeSuiAddr(raw: string): string {
  const clean = raw.replace(/^0x/i, '').toLowerCase();
  return `0x${clean.padStart(64, '0')}`;
}

async function fetchSuiTx(
  url: string,
  txHash: string,
  fetchFn: typeof fetch,
): Promise<{ readonly rpcOk: boolean; readonly tx: NormalizedSuiTx | null }> {
  if (url.toLowerCase().includes('graphql')) {
    try {
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          query:
            'query($digest: String!) { transactionBlock(digest: $digest) { effects { status checkpoint { sequenceNumber } balanceChanges { nodes { owner { address } coinType { repr } amount } } } } }',
          variables: { digest: txHash },
        }),
      });
      if (!res.ok) return { rpcOk: false, tx: null };
      const body = (await res.json()) as {
        data?: {
          transactionBlock?: {
            effects?: {
              status?: string;
              checkpoint?: { sequenceNumber?: number } | null;
              balanceChanges?: {
                nodes?: ReadonlyArray<{
                  owner?: { address?: string };
                  coinType?: { repr?: string };
                  amount?: string;
                }>;
              };
            };
          } | null;
        };
      };
      const block = body.data?.transactionBlock;
      if (block === undefined || block === null) return { rpcOk: true, tx: null };
      const status = (block.effects?.status ?? 'SUCCESS').toUpperCase();
      const credits: Array<{ owner: string; coinType: string }> = [];
      for (const node of block.effects?.balanceChanges?.nodes ?? []) {
        const amt = BigInt(node.amount ?? '0');
        if (amt > 0n && node.owner?.address !== undefined && node.coinType?.repr !== undefined) {
          credits.push({
            owner: normalizeSuiAddr(node.owner.address),
            coinType: normalizeSuiCoinType(node.coinType.repr),
          });
        }
      }
      return {
        rpcOk: true,
        tx: {
          failed: status !== 'SUCCESS',
          checkpointed: block.effects?.checkpoint != null,
          credits,
        },
      };
    } catch {
      return { rpcOk: false, tx: null };
    }
  }

  const rpcRes = await postJsonRpc(
    url,
    'sui_getTransactionBlock',
    [txHash, { showEffects: true, showBalanceChanges: true }],
    fetchFn,
  );
  if (!rpcRes.ok) return { rpcOk: false, tx: null };
  const block =
    (rpcRes.result as
      | {
          effects?: { status?: { status?: string } };
          checkpoint?: string | null;
          balanceChanges?: ReadonlyArray<{
            owner?: { AddressOwner?: string } | string;
            coinType?: string;
            amount?: string;
          }>;
        }
      | null
      | undefined) ?? null;
  if (block === null) return { rpcOk: true, tx: null };
  const status = (block.effects?.status?.status ?? 'success').toLowerCase();
  const credits: Array<{ owner: string; coinType: string }> = [];
  for (const ch of block.balanceChanges ?? []) {
    const amt = BigInt(ch.amount ?? '0');
    const owner =
      typeof ch.owner === 'string' ? ch.owner : ch.owner?.AddressOwner;
    if (amt > 0n && owner !== undefined && ch.coinType !== undefined) {
      credits.push({
        owner: normalizeSuiAddr(owner),
        coinType: normalizeSuiCoinType(ch.coinType),
      });
    }
  }
  return {
    rpcOk: true,
    tx: {
      failed: status !== 'success',
      checkpointed: block.checkpoint !== undefined && block.checkpoint !== null,
      credits,
    },
  };
}

async function inspectSuiNetwork(
  network: Network,
  txHash: string,
  rpcUrls: readonly string[],
  expected: TxLookupExpectedContext | undefined,
  fetchFn: typeof fetch,
): Promise<{ readonly rpcOk: boolean; readonly result?: TxLookupResult }> {
  for (const url of rpcUrls) {
    const fetched = await fetchSuiTx(url, txHash, fetchFn);
    if (!fetched.rpcOk) continue;
    const tx = fetched.tx;
    if (tx === null) return { rpcOk: true };

    const explorerTxUrl = explorerTxUrlFor(network, txHash);
    if (tx.failed) {
      return {
        rpcOk: true,
        result: {
          status: 'failed',
          txHash,
          family: 'sui',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: 'Transaction failed on chain',
          explanation:
            "This transaction failed on the network. Your money didn't leave your wallet, apart from the network fee.",
          rpcReachable: true,
        },
      };
    }

    if (expected === undefined) {
      return {
        rpcOk: true,
        result: {
          status: tx.checkpointed ? 'matched' : 'pending',
          txHash,
          family: 'sui',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: tx.checkpointed ? `Confirmed on ${network.name}` : `Pending on ${network.name}`,
          explanation: tx.checkpointed
            ? `Confirmed Sui transaction found on ${network.name}.`
            : `Pending on ${network.name}, confirming.`,
          rpcReachable: true,
        },
      };
    }

    const depositNorm = normalizeSuiAddr(expected.depositAddress);
    const toDeposit = tx.credits.filter((c) => c.owner === depositNorm);
    if (toDeposit.length === 0) {
      const actual = tx.credits[0]?.owner;
      return {
        rpcOk: true,
        result: {
          status: 'wrong_address',
          txHash,
          family: 'sui',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          ...(actual !== undefined ? { actualRecipient: actual } : {}),
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: 'Sent to a different address',
          explanation:
            actual !== undefined
              ? `This went to ${shortAddr(actual)}, not the payment address. zkpay can't move it.`
              : "This transaction did not credit the payment address. zkpay can't move it.",
          rpcReachable: true,
        },
      };
    }

    if (network.caip2 !== expected.caip2) {
      const wn = buildWrongNetworkCopy(network.name, expected);
      return {
        rpcOk: true,
        result: {
          status: 'wrong_network',
          txHash,
          family: 'sui',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          actualRecipient: expected.depositAddress,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: wn.headline,
          explanation: wn.explanation,
          recoveryHint: wn.recoveryHint,
          rpcReachable: true,
        },
      };
    }

    const expectedCoinType = normalizeSuiCoinType(
      expected.expectedAssetContract ?? SUI_NATIVE_COIN_TYPE,
    );
    const assetMatch = toDeposit.some((c) => c.coinType === expectedCoinType);
    if (!assetMatch) {
      const actualCoin = toDeposit[0]?.coinType ?? 'unknown coin';
      return {
        rpcOk: true,
        result: {
          status: 'wrong_asset',
          txHash,
          family: 'sui',
          foundNetworkCaip2: network.caip2,
          foundNetworkName: network.name,
          actualRecipient: expected.depositAddress,
          actualAsset: actualCoin,
          ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
          headline: 'Different asset received',
          explanation: `We received a different coin (${shortAddr(actualCoin)}) instead of ${expected.expectedSymbol} on ${network.name}. It still goes only to the recipient.`,
          recoveryHint: 'Inspect the payment record to verify balances or share the payment ref with the seller.',
          rpcReachable: true,
        },
      };
    }

    return {
      rpcOk: true,
      result: {
        status: tx.checkpointed ? 'matched' : 'pending',
        txHash,
        family: 'sui',
        foundNetworkCaip2: network.caip2,
        foundNetworkName: network.name,
        actualRecipient: expected.depositAddress,
        ...(explorerTxUrl !== undefined ? { explorerTxUrl } : {}),
        headline: tx.checkpointed ? `Confirmed on ${network.name}` : `Pending on ${network.name}`,
        explanation: tx.checkpointed
          ? `Your ${expected.expectedSymbol} transfer reached the payment address on ${network.name} and can only move to the recipient.`
          : `Pending on ${network.name}, confirming.`,
        rpcReachable: true,
      },
    };
  }
  return { rpcOk: false };
}

/**
 * Pure client-side transaction hash lookup across EVM, Solana, and Sui public RPCs,
 * with graceful optional hosted API enrichment (`GET /v2/transfers`) when online (`PAY-10`).
 * Makes ZERO requests to zkpay when `apiBaseUrl` is null or omitted (`TEST-04`).
 */
export async function lookupTransaction(
  rawHash: string,
  options: TxLookupOptions = {},
): Promise<TxLookupResult> {
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const txHash = rawHash.trim();
  const family = classifyTxHash(txHash);

  if (family === null) {
    return {
      status: 'invalid_hash',
      txHash,
      family: 'unknown',
      headline: 'Not a recognised transaction hash',
      explanation:
        'Paste a valid EVM (0x + 64 hex), Solana (base58 signature), or Sui (base58 digest) transaction hash.',
      rpcReachable: true,
    };
  }

  const expected = options.expected;
  if (expected !== undefined && family !== expected.family) {
    return {
      status: 'wrong_network',
      txHash,
      family,
      headline: 'Different blockchain family',
      explanation: `This looks like a ${family} transaction hash, while this payment expects ${expected.networkName} (${expected.family}). Cross-family sends cannot be located or moved by zkpay.`,
      recoveryHint: 'Double-check which network and wallet you sent from, or inspect the read-only record.',
      rpcReachable: true,
    };
  }

  const networks = orderedNetworksForFamily(family, expected);
  let anyRpcOk = false;
  let found: TxLookupResult | undefined;

  for (const net of networks) {
    const rpcUrls = resolveNetworkRpcs(net.caip2, expected?.caip2, options.rpcOverrideUrls);
    if (rpcUrls.length === 0) continue;

    const inspected =
      family === 'eip155'
        ? await inspectEvmNetwork(net, txHash, rpcUrls, expected, fetchFn)
        : family === 'solana'
          ? await inspectSolanaNetwork(net, txHash, rpcUrls, expected, fetchFn)
          : await inspectSuiNetwork(net, txHash, rpcUrls, expected, fetchFn);

    if (inspected.rpcOk) anyRpcOk = true;
    if (inspected.result !== undefined) {
      found = inspected.result;
      break;
    }
  }

  const enrichment = await fetchHostedTransferEnrichment(
    options.apiBaseUrl,
    found?.foundNetworkCaip2 ?? expected?.caip2,
    txHash,
    fetchFn,
  );

  if (found !== undefined) {
    return enrichment !== undefined ? { ...found, apiEnrichment: enrichment } : found;
  }

  if (!anyRpcOk) {
    return {
      status: 'rpc_error',
      txHash,
      family,
      ...(enrichment !== undefined ? { apiEnrichment: enrichment } : {}),
      headline: "Can't reach network RPCs right now",
      explanation:
        'None of the configured public network sources answered. Try again or switch to a custom RPC source.',
      rpcReachable: false,
    };
  }

  return {
    status: 'not_found',
    txHash,
    family,
    ...(enrichment !== undefined ? { apiEnrichment: enrichment } : {}),
    headline: 'Transaction not found yet',
    explanation:
      'We checked the networks for this family and did not find that transaction hash. If your exchange has not broadcast it yet, wait a few minutes and try again.',
    rpcReachable: true,
  };
}
