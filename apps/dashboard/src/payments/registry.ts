import {
  createRegistryClient,
  NETWORKS,
  type Asset,
  type Network,
  type Snapshot,
} from '@zkpay/registry';
import { isFamily } from '../families.ts';

const SUGGESTED_NETWORKS: readonly string[] = [NETWORKS.BASE, NETWORKS.BASE_SEPOLIA];
const SUGGESTED_SYMBOL = 'USDC';

/** The networks that take new payments. The suggested one comes first. */
export function openNetworks(registry: Snapshot, testMode: boolean): readonly Network[] {
  return firstWhere(
    createRegistryClient(registry)
      .listNetworks({ status: 'active' })
      .filter(({ family, testnet }) => isFamily(family) && testnet === testMode),
    ({ caip2 }) => SUGGESTED_NETWORKS.includes(caip2),
  );
}

/** The listed assets of a network. The suggested one comes first. */
export function assetsOn({ assets }: Snapshot, network: string): readonly Asset[] {
  return firstWhere(
    assets.filter((asset) => asset.network === network),
    ({ symbol }) => symbol === SUGGESTED_SYMBOL,
  );
}

function firstWhere<T>(items: readonly T[], isFirst: (item: T) => boolean): readonly T[] {
  return [...items.filter(isFirst), ...items.filter((item) => !isFirst(item))];
}

export function findNetwork({ networks }: Snapshot, caip2: string): Network | undefined {
  return networks.find((network) => network.caip2 === caip2);
}

export function networkName(registry: Snapshot, caip2: string): string {
  return findNetwork(registry, caip2)?.name ?? caip2;
}

export function findAsset({ assets }: Snapshot, id: string): Asset | undefined {
  return assets.find((asset) => isSameAsset(asset.id, id));
}

/** EVM addresses mean the same in capitals. In the other families capitals are part of the address. */
export function isSameAsset(one: string, other: string): boolean {
  return (
    one === other || (one.startsWith('eip155:') && one.toLowerCase() === other.toLowerCase())
  );
}

export function explorerHref(
  registry: Snapshot,
  network: string,
  kind: 'tx' | 'address',
  value: string,
): string | undefined {
  const explorer = findNetwork(registry, network)?.explorers[0];
  return explorer && `${explorer.base}${explorer[kind].replace(/\{\w+\}/, value)}`;
}
