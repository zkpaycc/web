import { eip155Adapter } from '@zkpay/chains/evm';
import { solanaAdapter } from '@zkpay/chains/solana';
import { suiAdapter } from '@zkpay/chains/sui';
import {
  createAdapterSet,
  toCaip19,
  toCaip2,
  type AdapterSet,
  type AnyFamilyAdapter,
  type AssetRef,
  type DecodedId,
} from '@zkpay/core';
import {
  NETWORK_REF_MAP,
  activeAnchors,
  createRegistryClient,
  getExplorerAddressUrl,
  getExplorerTxUrl,
  getSnapshot,
  isDeployed,
  isOpen,
  type Asset,
  type RegistryClient,
  type SchemeDeployment,
} from '@zkpay/registry';
import { bytesToHex } from 'viem';

export const PAY_ADAPTERS: AdapterSet = createAdapterSet([eip155Adapter, solanaAdapter, suiAdapter]);

export const PAY_REGISTRY: RegistryClient = createRegistryClient(getSnapshot());

function deploymentsOn(caip2: string, registry: RegistryClient = PAY_REGISTRY): readonly SchemeDeployment[] {
  return registry.getSnapshot().schemeDeployments.filter((deployment) => deployment.caip2 === caip2);
}

/** The code of a contract doesn't tell whose it is, because anyone can publish it again. */
export function listedContract(
  caip2: string,
  anchor: string,
  registry?: RegistryClient,
): SchemeDeployment | undefined {
  return deploymentsOn(caip2, registry).find((deployment) => activeAnchors(deployment).includes(anchor));
}

export function hasSuiDeployment(caip2: string, registry?: RegistryClient): boolean {
  return deploymentsOn(caip2, registry).some(
    (deployment) =>
      isDeployed(deployment) &&
      deployment.scheme === 'sui/1' &&
      deployment.packageId !== undefined &&
      deployment.rootId !== undefined,
  );
}

export function listedSuiDeployment(
  caip2: string,
  packageId: string,
  rootId: string,
  registry?: RegistryClient,
): SchemeDeployment | undefined {
  return deploymentsOn(caip2, registry).find(
    (deployment) =>
      isDeployed(deployment) && deployment.packageId === packageId && deployment.rootId === rootId,
  );
}

export function isClosedForNewPayments(caip2: string, registry?: RegistryClient): boolean {
  const deployments = deploymentsOn(caip2, registry);
  return deployments.some(isDeployed) && !deployments.some(isOpen);
}

export function sharesContract(caip2: string, other: string): boolean {
  const first = deploymentsOn(caip2).find(isDeployed);
  const second = deploymentsOn(other).find(isDeployed);
  if (first === undefined || second === undefined) return false;
  const firstFamily = PAY_REGISTRY.getNetwork(caip2)?.family ?? first.scheme.split('/')[0];
  const secondFamily = PAY_REGISTRY.getNetwork(other)?.family ?? second.scheme.split('/')[0];
  return firstFamily === secondFamily && first.anchor === second.anchor;
}

export function transactionUrl(caip2: string, hash: string): string | undefined {
  const network = PAY_REGISTRY.getNetwork(caip2);
  return network === undefined ? undefined : getExplorerTxUrl(network, encodeURIComponent(hash));
}

export function addressUrl(caip2: string, address: string): string | undefined {
  const network = PAY_REGISTRY.getNetwork(caip2);
  return network === undefined ? undefined : getExplorerAddressUrl(network, encodeURIComponent(address));
}

export interface PaymentNetwork {
  readonly caip2: string;
  readonly networkName: string;
  readonly testnet: boolean;
}

export function networkOf({ familyName = 'unknown', fields }: DecodedId): PaymentNetwork {
  const { family, networkRef } = fields;
  const listed = PAY_REGISTRY.getNetworkByRef(familyName, networkRef);
  const caip2 =
    listed?.caip2 ?? toCaip2(family, networkRef, NETWORK_REF_MAP) ?? `${familyName}:${bytesToHex(networkRef)}`;
  return { caip2, networkName: listed?.name ?? caip2, testnet: listed?.testnet ?? false };
}

export interface PaymentDisplay extends PaymentNetwork {
  readonly caip19: string;
  readonly assetRef: AssetRef & { readonly decimals: number };
  readonly registryAsset: Asset | undefined;
  readonly contractAddress: string | undefined;
}

function tokenAddressOf({ familyName, fields, terms }: DecodedId, adapter: AnyFamilyAdapter): string | undefined {
  if (terms.asset === undefined) return undefined;
  const formatted = adapter.formatToken?.(terms.asset, fields.networkRef);
  if (formatted !== undefined) return formatted;
  const address = familyName === 'solana' ? terms.asset.subarray(1) : terms.asset;
  return adapter.formatAddress(address, fields.networkRef);
}

export function nativeDecimals(familyName: string | undefined): number {
  const adapter = familyName === undefined ? undefined : PAY_ADAPTERS.getByFamily(familyName);
  return adapter?.nativeDecimals ?? (familyName === 'eip155' ? 18 : 9);
}

export function resolvePaymentDisplay(decoded: DecodedId, adapter: AnyFamilyAdapter): PaymentDisplay {
  const { familyName, fields, terms } = decoded;
  const raw = terms.asset ?? null;
  const network = networkOf(decoded);
  const caip19 =
    toCaip19(fields.family, fields.networkRef, terms.asset, NETWORK_REF_MAP) ??
    `${network.caip2}/${raw === null ? 'native' : 'custom:unknown'}`;
  const registryAsset = PAY_REGISTRY.getAsset(caip19);
  const decimals = registryAsset?.decimals ?? (raw === null ? nativeDecimals(familyName) : 0);
  return {
    ...network,
    caip19,
    assetRef: { caip19, raw, decimals },
    registryAsset,
    contractAddress: tokenAddressOf(decoded, adapter),
  };
}
