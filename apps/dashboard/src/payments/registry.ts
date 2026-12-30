import {
  createRegistryClient,
  isOpen,
  isServed,
  type Asset,
  type Network,
  type SchemeDeployment,
  type Snapshot,
} from '@zkpay/registry';
import { suggestedFirst } from '@zkpay/ui/lib/suggested-networks';
import { isFamily, type Family } from '../families.ts';

const SUGGESTED_SYMBOL = 'USDC';

export function openNetworks(registry: Snapshot, testMode: boolean): readonly Network[] {
  return allOpenNetworks(registry).filter(({ testnet }) => testnet === testMode);
}

export function modeNetworks(registry: Snapshot, testMode: boolean): readonly Network[] {
  return suggestedFirst(
    registry.networks.filter((network) => network.testnet === testMode && isFamily(network.family)),
  );
}

export function allOpenNetworks(registry: Snapshot): readonly Network[] {
  return networksWith(isOpen, registry);
}

export function servedNetworks(registry: Snapshot): readonly Network[] {
  return [...new Set([...allOpenNetworks(registry), ...networksWith(isServed, registry)])];
}

function networksWith(
  isWanted: (deployment: SchemeDeployment) => boolean,
  registry: Snapshot,
): readonly Network[] {
  const networks = createRegistryClient(registry).listNetworks({ deployment: isWanted });
  return suggestedFirst(networks.filter(({ family }) => isFamily(family)));
}

export function mainnetNames({ networks }: Snapshot, family: Family): string {
  const mainnets = networks.filter((network) => network.family === family && !network.testnet);
  return new Intl.ListFormat('en-GB').format(mainnets.map(({ name }) => name));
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
