import { getPublicRpcs } from '@zkpay/registry/public-rpcs';
import { createEip155Reader } from '@zkpay/sdk/evm';
import { createSolanaRpcReader } from '@zkpay/sdk/solana';
import { createSuiGraphqlReader } from '@zkpay/sdk/sui';
import { readSetting, saveSetting } from '@zkpay/ui/lib/display-settings';
import type { EvmAddChainParams } from '@zkpay/wallets';
import { PAY_REGISTRY } from './registry.ts';

export type RpcOverrides = Readonly<Record<string, readonly string[]>>;

const SAVED_SOURCES_KEY = 'zkpay.customRpcs.v2';

/** The `@zkpay` readers throw for any URL that this refuses. */
export function isRpcUrl(text: string): boolean {
  if (!URL.canParse(text)) return false;
  const { protocol, username, password } = new URL(text);
  return ['http:', 'https:'].includes(protocol) && username === '' && password === '';
}

function readSavedSources(): RpcOverrides {
  try {
    const saved: unknown = JSON.parse(readSetting(SAVED_SOURCES_KEY) ?? '{}');
    return typeof saved === 'object' && saved !== null ? (saved as RpcOverrides) : {};
  } catch {
    return {};
  }
}

export function saveCustomRpcUrl(caip2: string, url: string): void {
  const saved = readSavedSources();
  const others = saved[caip2]?.filter((other) => other !== url) ?? [];
  saveSetting(SAVED_SOURCES_KEY, JSON.stringify({ ...saved, [caip2]: [url, ...others] }));
}

/** The public Sui gRPC URLs: `zkpay-recover sweep` needs one, and this page reads only GraphQL. */
function publicSuiFullnodes(caip2: string): readonly string[] {
  if (!caip2.startsWith('sui:')) return [];
  return getPublicRpcs(caip2).filter((url) => !/\/graphql\/?(\?|$)/.test(url));
}

/**
 * The overrides of that network alone if it has any. Otherwise the sources that this browser saved, then the public
 * ones from `@zkpay/registry/public-rpcs`, which need no key.
 */
export function getRpcUrlsForNetwork(caip2: string, overrides: RpcOverrides = {}): string[] {
  const chosen = overrides[caip2] ?? [];
  if (chosen.length > 0) return [...new Set(chosen)];
  const saved = readSavedSources()[caip2] ?? [];
  const unreadable = publicSuiFullnodes(caip2);
  return [...new Set([...saved, ...getPublicRpcs(caip2)])].filter((url) => isRpcUrl(url) && !unreadable.includes(url));
}

export function getRecoverRpcUrl(caip2: string, activeRpcUrl: string | undefined): string | undefined {
  return caip2.startsWith('sui:') ? publicSuiFullnodes(caip2)[0] : activeRpcUrl;
}

export function createReaderForFamily(family: string, rpcUrl: string | readonly string[]): unknown {
  switch (family) {
    case 'eip155':
      return createEip155Reader(rpcUrl);
    case 'solana':
      return createSolanaRpcReader(rpcUrl);
    case 'sui':
      return createSuiGraphqlReader(rpcUrl);
    default:
      return undefined;
  }
}

export function buildEvmAddChainParams(caip2: string, overrides?: RpcOverrides): EvmAddChainParams | undefined {
  const network = PAY_REGISTRY.getNetwork(caip2);
  const rpcUrls = getRpcUrlsForNetwork(caip2, overrides);
  if (network?.family !== 'eip155' || rpcUrls.length === 0) return undefined;

  const { assets } = PAY_REGISTRY.getSnapshot();
  const native = assets.find((asset) => asset.network === caip2 && asset.standard === 'native');
  const { symbol, decimals } = native ?? { symbol: 'ETH', decimals: 18 };
  const blockExplorerUrls = network.explorers.map(({ base }) => base);
  return {
    chainName: network.name,
    nativeCurrency: { name: symbol === 'ETH' ? 'Ether' : symbol, symbol, decimals },
    rpcUrls,
    ...(blockExplorerUrls.length > 0 ? { blockExplorerUrls } : {}),
  };
}
