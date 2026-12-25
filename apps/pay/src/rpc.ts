import {
  createAdapterSet,
  toCaip19,
  toCaip2,
  type AdapterSet,
  type AssetRef,
  type DecodedId,
} from '@zkpay/core';
import { createEip155Reader, eip155Adapter } from '@zkpay/sdk/evm';
import { createSolanaRpcReader, solanaAdapter } from '@zkpay/sdk/solana';
import { createSuiGraphqlReader, suiAdapter } from '@zkpay/sdk/sui';
import {
  SUI_NETWORK_REF_MAP,
  createRegistryClient,
  getSnapshot,
  type Asset,
  type Network,
  type RegistryClient,
} from '@zkpay/registry';
import { getPublicRpcs } from '@zkpay/registry/public-rpcs';
import { isRpcUrl } from '@zkpay/ui';
import type { EvmAddChainParams } from '@zkpay/wallets';

export const PAY_ADAPTERS: AdapterSet = createAdapterSet([
  eip155Adapter,
  solanaAdapter,
  suiAdapter,
]);

export const PAY_REGISTRY: RegistryClient = createRegistryClient(getSnapshot());

const CUSTOM_RPC_STORAGE_KEY = 'zkpay.customRpcs.v2';

function readCustomRpcMap(): Record<string, string[]> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(CUSTOM_RPC_STORAGE_KEY);
    if (raw === null) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    return parsed as Record<string, string[]>;
  } catch {
    return {};
  }
}

export function saveCustomRpcUrl(caip2: string, url: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const map = readCustomRpcMap();
    const existing = map[caip2] ?? [];
    map[caip2] = [url, ...existing.filter((u) => u !== url)];
    localStorage.setItem(CUSTOM_RPC_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore private-mode storage errors
  }
}

/** RPC URLs by CAIP-2 network. */
export type RpcOverrides = Readonly<Record<string, readonly string[]>>;

/**
 * The overrides of that network alone if it has any. Otherwise the saved custom URLs, then the
 * keyless public ones from `@zkpay/registry/public-rpcs` (`D-170`).
 */
export function getRpcUrlsForNetwork(caip2: string, overrides: RpcOverrides = {}): string[] {
  const overrideUrls = overrides[caip2] ?? [];
  if (overrideUrls.length > 0) return [...new Set(overrideUrls)];
  const custom = readCustomRpcMap()[caip2] ?? [];
  const suiFullnodes = getPublicSuiFullnodes(caip2);
  return [...new Set([...custom, ...getPublicRpcs(caip2)])].filter(
    (url) => isRpcUrl(url) && !suiFullnodes.includes(url),
  );
}

/** The public Sui gRPC URLs: `zkpay-recover sweep` needs one, and this page reads only GraphQL. */
function getPublicSuiFullnodes(caip2: string): readonly string[] {
  if (!caip2.startsWith('sui:')) return [];
  return getPublicRpcs(caip2).filter((url) => !/\/graphql\/?(\?|$)/.test(url));
}

export function getRecoverRpcUrl(caip2: string, activeRpcUrl: string | undefined): string | undefined {
  return caip2.startsWith('sui:') ? getPublicSuiFullnodes(caip2)[0] : activeRpcUrl;
}

export function createReaderForFamily(
  family: string,
  rpcUrl: string | readonly string[],
): unknown {
  if (family === 'eip155') {
    return createEip155Reader(rpcUrl);
  }
  if (family === 'solana') {
    return createSolanaRpcReader(rpcUrl);
  }
  if (family === 'sui') {
    return createSuiGraphqlReader(rpcUrl);
  }
  return undefined;
}

export interface ResolvedPaymentAssetDisplay {
  readonly caip2: string;
  readonly network: Network | undefined;
  readonly networkName: string;
  readonly testnet: boolean;
  readonly caip19: string;
  readonly assetRef: AssetRef;
  readonly registryAsset: Asset | undefined;
  readonly symbol: string | undefined;
  readonly decimals: number;
  readonly contractAddress: string | undefined;
  readonly explorerAddressBase: string | undefined;
  readonly explorerTxBase: string | undefined;
}

/** Maximum RFC 3339 timestamp (`9999-12-31T23:59:59Z`) representable safely in `Date`. */
export const MAX_RFC3339_EPOCH_SECONDS = 253_402_300_799n;

/**
 * Formats an advisory `quote_expiry` (`uint:1-8` Unix seconds) safely with pure `BigInt`
 * comparison so extreme values (up to `2^64 - 1`) never throw `RangeError` in `Date.toISOString()`.
 */
export function formatQuoteExpirySafe(seconds: bigint): {
  readonly iso: string | null;
  readonly seconds: string;
  readonly expired: boolean;
} {
  const expired = seconds * 1000n < BigInt(Date.now());
  if (seconds > MAX_RFC3339_EPOCH_SECONDS) {
    return { iso: null, seconds: seconds.toString(10), expired };
  }
  const iso = new Date(Number(seconds) * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  return { iso, seconds: seconds.toString(10), expired };
}

export function resolvePaymentDisplay(decoded: DecodedId): ResolvedPaymentAssetDisplay {
  const family = decoded.familyName ?? 'unknown';
  const network = PAY_REGISTRY.getNetworkByRef(family, decoded.fields.networkRef);
  const caip2 =
    network?.caip2 ??
    toCaip2(decoded.fields.family, decoded.fields.networkRef, SUI_NETWORK_REF_MAP) ??
    `${family}:0x${Array.from(decoded.fields.networkRef, (b) => b.toString(16).padStart(2, '0')).join('')}`;

  const adapter = PAY_ADAPTERS.getByFamily(family);
  const assetTermBytes = decoded.terms.asset;
  const canonicalCaip19 = toCaip19(
    decoded.fields.family,
    decoded.fields.networkRef,
    assetTermBytes,
    SUI_NETWORK_REF_MAP,
  );
  const caip19 =
    canonicalCaip19 ??
    (assetTermBytes === undefined ? `${caip2}/native` : `${caip2}/custom:unknown`);

  let contractAddress: string | undefined;
  if (assetTermBytes !== undefined) {
    if (family === 'eip155' && assetTermBytes.length === 20) {
      const hex =
        '0x' + Array.from(assetTermBytes, (b) => b.toString(16).padStart(2, '0')).join('');
      if (adapter !== undefined && decoded.schemeKnown) {
        try {
          contractAddress = adapter.formatAddress(assetTermBytes, decoded.fields.networkRef);
        } catch {
          contractAddress = hex;
        }
      } else {
        contractAddress = hex;
      }
    } else if (family === 'solana' && (assetTermBytes.length === 33 || assetTermBytes.length === 32)) {
      const mintBytes = assetTermBytes.length === 33 ? assetTermBytes.slice(1) : assetTermBytes;
      if (adapter !== undefined && decoded.schemeKnown) {
        try {
          contractAddress = adapter.formatAddress(mintBytes, decoded.fields.networkRef);
        } catch {
          contractAddress = undefined;
        }
      }
    } else if (family === 'sui') {
      contractAddress = new TextDecoder().decode(assetTermBytes);
    }
  }

  const registryAsset = PAY_REGISTRY.getAsset(caip19);
  const firstExplorer = network?.explorers[0];
  const decimals =
    registryAsset?.decimals ?? (assetTermBytes === undefined ? (family === 'eip155' ? 18 : 9) : 0);

  return {
    caip2,
    network,
    networkName: network?.name ?? caip2,
    testnet: network?.testnet ?? false,
    caip19,
    assetRef: {
      caip19,
      raw: assetTermBytes ?? null,
      decimals,
    },
    registryAsset,
    symbol: registryAsset?.symbol,
    decimals,
    contractAddress,
    explorerAddressBase:
      firstExplorer !== undefined ? `${firstExplorer.base}${firstExplorer.address}` : undefined,
    explorerTxBase:
      firstExplorer !== undefined ? `${firstExplorer.base}${firstExplorer.tx}` : undefined,
  };
}

export function buildEvmAddChainParams(
  caip2: string,
  overrides?: RpcOverrides,
): EvmAddChainParams | undefined {
  const network = PAY_REGISTRY.getNetwork(caip2);
  if (network === undefined || network.family !== 'eip155') return undefined;
  const rpcUrls = getRpcUrlsForNetwork(caip2, overrides).filter((u) =>
    /^https?:\/\//i.test(u),
  );
  if (rpcUrls.length === 0) return undefined;

  const snap = PAY_REGISTRY.getSnapshot();
  const nativeAsset = snap.assets.find(
    (a) => a.network === caip2 && a.standard === 'native',
  );
  const symbol = nativeAsset?.symbol ?? 'ETH';
  const decimals = nativeAsset?.decimals ?? 18;
  const explorerUrls = network.explorers
    .map((e) => e.base)
    .filter((u) => /^https?:\/\//i.test(u));

  return {
    chainName: network.name,
    nativeCurrency: {
      name: symbol === 'ETH' ? 'Ether' : symbol,
      symbol,
      decimals,
    },
    rpcUrls,
    ...(explorerUrls.length > 0 ? { blockExplorerUrls: explorerUrls } : {}),
  };
}
