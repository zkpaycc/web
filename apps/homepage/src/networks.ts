import { createRegistryClient, getSnapshot, isOpen, type Snapshot } from '@zkpay/registry';
import { DOLLAR_COINS } from '@zkpay/ui/lib/suggested-amount';

export interface Coin {
  readonly symbol: string;
  readonly decimals: number;
  /** How much has to wait at an address before our bot forwards it, in the smallest unit. */
  readonly minimum: bigint;
}

export interface NetworkFacts {
  readonly name: string;
  readonly isTestnet: boolean;
  readonly isOpen: boolean;
  readonly coins: readonly Coin[];
}

function byDollarCoinFirst(a: Coin, b: Coin): number {
  const rank = ({ symbol }: Coin): number =>
    DOLLAR_COINS.includes(symbol) ? DOLLAR_COINS.indexOf(symbol) : DOLLAR_COINS.length;
  return rank(a) - rank(b);
}

export function listNetworkFacts(snapshot: Snapshot = getSnapshot()): NetworkFacts[] {
  const open = createRegistryClient(snapshot).listNetworks({ deployment: isOpen });
  const openIds = new Set(open.map(({ caip2 }) => caip2));
  return snapshot.networks
    .map(({ caip2, name, testnet }) => ({
      name,
      isTestnet: testnet,
      isOpen: openIds.has(caip2),
      coins: snapshot.assets
        .filter((asset) => asset.network === caip2)
        .map(({ symbol, decimals, sweepThreshold }) => ({
          symbol,
          decimals,
          minimum: BigInt(sweepThreshold),
        }))
        .sort(byDollarCoinFirst),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export function listMainnets(): NetworkFacts[] {
  return listNetworkFacts().filter(({ isTestnet }) => !isTestnet);
}

export function countCoins(networks: readonly NetworkFacts[]): number {
  return new Set(networks.flatMap(({ coins }) => coins.map(({ symbol }) => symbol))).size;
}
