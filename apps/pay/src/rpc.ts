import { createAdapterSet, type AdapterSet, type AssetRef, type DecodedId } from '@zkpay/core';
import { createEip155Reader, eip155Adapter } from '@zkpay/family-evm';
import { createSolanaRpcReader, solanaAdapter } from '@zkpay/family-solana';
import { createSuiGraphqlReader, suiAdapter } from '@zkpay/family-sui';
import {
  createRegistryClient,
  getSnapshot,
  type Asset,
  type Network,
  type RegistryClient,
} from '@zkpay/registry';
import { getPublicRpcs } from '@zkpay/registry/public-rpcs';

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

/**
 * Returns user-saved custom RPC URLs first, followed by keyless public fallback URLs from
 * `@zkpay/registry/public-rpcs` (`D-170`), plus optional test/env override URL.
 */
export function getRpcUrlsForNetwork(caip2: string, overrideUrls?: readonly string[]): string[] {
  if (overrideUrls !== undefined && overrideUrls.length > 0) {
    return [...new Set(overrideUrls)];
  }
  const custom = readCustomRpcMap()[caip2] ?? [];
  const pub = getPublicRpcs(caip2);
  return [...new Set([...custom, ...pub])];
}

export function createReaderForFamily(family: string, rpcUrl: string): unknown {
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

export function resolvePaymentDisplay(decoded: DecodedId): ResolvedPaymentAssetDisplay {
  const family = decoded.familyName ?? 'unknown';
  const network = PAY_REGISTRY.getNetworkByRef(family, decoded.fields.networkRef);
  const caip2 =
    network?.caip2 ??
    (family === 'eip155'
      ? `eip155:${BigInt('0x' + Array.from(decoded.fields.networkRef, (b) => b.toString(16).padStart(2, '0')).join('')).toString(10)}`
      : `${family}:unknown`);

  const adapter = PAY_ADAPTERS.getByFamily(family);
  const assetTermBytes = decoded.terms.asset;
  let caip19: string;
  let contractAddress: string | undefined;

  if (assetTermBytes === undefined) {
    // Native coin
    const slip44 = family === 'eip155' ? '60' : family === 'solana' ? '501' : family === 'sui' ? '784' : '0';
    caip19 = `${caip2}/slip44:${slip44}`;
  } else if (family === 'eip155' && assetTermBytes.length === 20) {
    const hex =
      '0x' + Array.from(assetTermBytes, (b) => b.toString(16).padStart(2, '0')).join('');
    contractAddress =
      adapter !== undefined ? adapter.formatAddress(assetTermBytes, decoded.fields.networkRef) : hex;
    caip19 = `${caip2}/erc20:${hex.toLowerCase()}`;
  } else if (family === 'solana') {
    // Solana asset term: [1B token program marker || 32B mint] or 32B mint
    const mintBytes = assetTermBytes.length === 33 ? assetTermBytes.slice(1) : assetTermBytes;
    contractAddress =
      adapter !== undefined ? adapter.formatAddress(mintBytes, decoded.fields.networkRef) : undefined;
    caip19 = contractAddress !== undefined ? `${caip2}/token:${contractAddress}` : `${caip2}/token:unknown`;
  } else if (family === 'sui') {
    const coinType = new TextDecoder().decode(assetTermBytes);
    contractAddress = coinType;
    caip19 = `${caip2}/coin:${coinType}`;
  } else {
    caip19 = `${caip2}/custom:unknown`;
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
