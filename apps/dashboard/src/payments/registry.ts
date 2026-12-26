import { createRegistryClient, type Asset, type Network, type Snapshot } from '@zkpay/registry';
import { suggestedFirst } from '@zkpay/ui/lib/suggested-networks';
import { isFamily } from '../families.ts';

const SUGGESTED_SYMBOL = 'USDC';

export function openNetworks(registry: Snapshot, testMode: boolean): readonly Network[] {
  return allOpenNetworks(registry).filter(({ testnet }) => testnet === testMode);
}

export function allOpenNetworks(registry: Snapshot): readonly Network[] {
  const open = createRegistryClient(registry).listNetworks({ status: 'active' });
  return suggestedFirst(open.filter(({ family }) => isFamily(family)));
}

export function assetsOn({ assets }: Snapshot, network: string): readonly Asset[] {
  const isSuggested = ({ symbol }: Asset): boolean => symbol === SUGGESTED_SYMBOL;
  const listed = assets.filter((asset) => asset.network === network);
  return [...listed.filter(isSuggested), ...listed.filter((asset) => !isSuggested(asset))];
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
