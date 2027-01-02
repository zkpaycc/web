import type { Eip155Reader } from '@zkpay/chains/evm';
import type { SolanaReader } from '@zkpay/chains/solana';
import type { SuiReader } from '@zkpay/chains/sui';
import { fromCaip2 } from '@zkpay/core';
import { getPublicRpcs } from '@zkpay/registry/public-rpcs';
import { WrongNetworkError } from '@zkpay/sdk';
import { readSetting, saveSetting } from '@zkpay/ui/lib/settings';
import { describeEvmNetwork, type EvmAddChainParams } from '@zkpay/wallets';
import { hexToBytes, zeroAddress, type Hex } from 'viem';
import { PAY_ADAPTERS, PAY_REGISTRY } from './registry.ts';

export type RpcOverrides = Readonly<Record<string, readonly string[]>>;

const SAVED_SOURCES_KEY = 'zkpay.sources';

/** The `@zkpay` readers throw for any URL that this refuses. */
export function isRpcUrl(text: string): boolean {
  if (!URL.canParse(text)) return false;
  const { protocol, username, password } = new URL(text);
  return ['http:', 'https:'].includes(protocol) && username === '' && password === '';
}

export function hostOf(url: string): string {
  return URL.canParse(url) ? new URL(url).host : url;
}

function readSavedSources(): RpcOverrides {
  try {
    const saved: unknown = JSON.parse(readSetting(SAVED_SOURCES_KEY) ?? '{}');
    return typeof saved === 'object' && saved !== null ? (saved as RpcOverrides) : {};
  } catch {
    return {};
  }
}

export function saveCustomRpcUrl(caip2: string, url: string, refusedHosts: readonly string[] = []): void {
  const saved = readSavedSources();
  const others = saved[caip2]?.filter((other) => other !== url && !refusedHosts.includes(hostOf(other))) ?? [];
  saveSetting(SAVED_SOURCES_KEY, JSON.stringify({ ...saved, [caip2]: [url, ...others] }));
}

/** The registry lists gRPC nodes too, but this page reads Sui only through GraphQL. */
function publicSuiFullnodes(caip2: string): readonly string[] {
  if (!caip2.startsWith('sui:')) return [];
  return getPublicRpcs(caip2).filter((url) => !/\/graphql\/?(\?|$)/.test(url));
}

/** The registry lists it for programs. It answers no request that comes from a website. */
const SOLANA_NODE_WITHOUT_WEBSITES = 'https://api.mainnet-beta.solana.com';

export function getRpcUrlsForNetwork(caip2: string, overrides: RpcOverrides = {}): string[] {
  const chosen = overrides[caip2] ?? [];
  if (chosen.length > 0) return [...new Set(chosen)];
  const saved = readSavedSources()[caip2] ?? [];
  const unreadable = [SOLANA_NODE_WITHOUT_WEBSITES, ...publicSuiFullnodes(caip2)];
  return [...new Set([...saved, ...getPublicRpcs(caip2)])].filter((url) => isRpcUrl(url) && !unreadable.includes(url));
}

export function getRecoverRpcUrl(caip2: string, activeRpcUrl: string | undefined): string | undefined {
  return caip2.startsWith('sui:') ? publicSuiFullnodes(caip2)[0] : activeRpcUrl;
}

/** Skips every source that serves another network. */
export function createReaderForFamily(
  family: string,
  rpcUrl: string | readonly string[],
  networkRef: Uint8Array,
): unknown {
  return PAY_ADAPTERS.getByFamily(family)?.createReader(rpcUrl, { network: networkRef });
}

function networkRefOf(caip2: string): Uint8Array | undefined {
  const listed = PAY_REGISTRY.getNetwork(caip2);
  return listed === undefined ? fromCaip2(caip2)?.networkRef : hexToBytes(listed.networkRef as Hex);
}

const ANY_QUESTION: Readonly<Record<string, (reader: unknown) => Promise<unknown>>> = {
  eip155: (reader) => (reader as Eip155Reader).getBalance(zeroAddress),
  solana: (reader) => (reader as SolanaReader).getGenesisHash(),
  sui: (reader) => (reader as SuiReader).chainIdentifier(),
};

export type SourceProblem = 'another_network' | 'no_answer';

/** Any question will do, because a reader checks the network before the first one. */
export async function findSourceProblem(caip2: string, url: string): Promise<SourceProblem | undefined> {
  const family = caip2.split(':')[0] ?? '';
  const networkRef = networkRefOf(caip2);
  const ask = ANY_QUESTION[family];
  if (networkRef === undefined || ask === undefined) return 'no_answer';
  try {
    await ask(createReaderForFamily(family, url, networkRef));
    return undefined;
  } catch (error) {
    return error instanceof WrongNetworkError ? 'another_network' : 'no_answer';
  }
}

export function buildEvmAddChainParams(caip2: string, overrides?: RpcOverrides): EvmAddChainParams | undefined {
  return describeEvmNetwork(PAY_REGISTRY.getSnapshot(), caip2, getRpcUrlsForNetwork(caip2, overrides));
}
