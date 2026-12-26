import type { Snapshot } from '@zkpay/registry';
import { NotSentError, beforeSending } from '../errors.ts';
import type { Eip1193Provider } from './types.ts';

const SWITCH_TIMEOUT_MS = 2_500;
const SWITCH_POLL_MS = 100;
/** MetaMask's code for a network that the wallet doesn't know. EIP-3326 names none. */
const UNRECOGNIZED_CHAIN = 4902;

export interface EvmAddChainParams {
  readonly chainName: string;
  readonly nativeCurrency: {
    readonly name: string;
    readonly symbol: string;
    readonly decimals: number;
  };
  readonly rpcUrls: readonly string[];
  readonly blockExplorerUrls?: readonly string[];
}

/** What a wallet has to know to add the network. */
export function describeEvmNetwork(
  { networks, assets }: Snapshot,
  caip2: string,
  rpcUrls: readonly string[],
): EvmAddChainParams | undefined {
  const network = networks.find((listed) => listed.caip2 === caip2);
  const coin = assets.find((asset) => asset.network === caip2 && asset.standard === 'native');
  if (network?.family !== 'eip155' || coin === undefined || rpcUrls.length === 0) return undefined;
  const { symbol, decimals, name = symbol } = coin;
  return {
    chainName: network.name,
    nativeCurrency: { name, symbol, decimals },
    rpcUrls,
    blockExplorerUrls: network.explorers.map(({ base }) => base),
  };
}

export class EvmNetworkMismatchError extends NotSentError {
  override readonly name = 'EvmNetworkMismatchError';
  readonly expectedChainId: number;
  readonly actualChainId: number | null;

  constructor(expectedChainId: number, actualChainId: number | null) {
    super(
      'wrong-network',
      actualChainId === null
        ? `Wallet did not switch to chain ${String(expectedChainId)}. Switch networks in your wallet and try again.`
        : `Wallet is on chain ${String(actualChainId)}, expected chain ${String(expectedChainId)}. Switch networks in your wallet and try again.`,
    );
    this.expectedChainId = expectedChainId;
    this.actualChainId = actualChainId;
  }
}

export function parseChainId(value: unknown): number | null {
  const chainId = typeof value === 'string' ? Number(value) : value;
  return typeof chainId === 'number' && Number.isSafeInteger(chainId) && chainId > 0 ? chainId : null;
}

export async function readVerifiedEvmChainId(provider: Eip1193Provider): Promise<number | null> {
  const chainId = parseChainId(await provider.request({ method: 'eth_chainId' }));
  if (chainId === null) return null;
  try {
    const netVersion = parseChainId(await provider.request({ method: 'net_version' }));
    return netVersion === null || netVersion === chainId ? chainId : null;
  } catch {
    // Not every wallet knows this older method.
    return chainId;
  }
}

export function switchOrAddEvmChain(
  provider: Eip1193Provider,
  chainId: number,
  addParams?: EvmAddChainParams,
  options?: { readonly syncTimeoutMs?: number },
): Promise<void> {
  return beforeSending(async () => {
    if ((await readVerifiedEvmChainId(provider)) === chainId) return;
    await requestChain(provider, chainId, addParams);
    const actual = await waitForChain(provider, chainId, options?.syncTimeoutMs ?? SWITCH_TIMEOUT_MS);
    if (actual !== chainId) throw new EvmNetworkMismatchError(chainId, actual);
  });
}

async function requestChain(
  provider: Eip1193Provider,
  id: number,
  addParams: EvmAddChainParams | undefined,
): Promise<void> {
  const chainId = `0x${id.toString(16)}`;
  try {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
  } catch (error: unknown) {
    if (!isUnrecognizedChain(error) || addParams === undefined || addParams.rpcUrls.length === 0) throw error;
    const { blockExplorerUrls = [], ...chain } = addParams;
    const explorers = blockExplorerUrls.length > 0 ? { blockExplorerUrls } : {};
    await provider.request({
      method: 'wallet_addEthereumChain',
      params: [{ chainId, ...chain, ...explorers }],
    });
  }
}

/** MetaMask on a phone wraps the code (https://github.com/MetaMask/metamask-mobile/issues/2944). */
function isUnrecognizedChain(error: unknown): boolean {
  const { code, data, cause } = Object(error) as {
    readonly code?: unknown;
    readonly data?: { readonly originalError?: { readonly code?: unknown } };
    readonly cause?: { readonly code?: unknown };
  };
  return [code, data?.originalError?.code, cause?.code].includes(UNRECOGNIZED_CHAIN);
}

/** MetaMask on a phone answers a request to switch before `eth_chainId` names the new network. */
async function waitForChain(
  provider: Eip1193Provider,
  chainId: number,
  timeoutMs: number,
): Promise<number | null> {
  const deadline = Date.now() + timeoutMs;
  let actual = await readVerifiedEvmChainId(provider);
  while (actual !== chainId && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, SWITCH_POLL_MS));
    actual = await readVerifiedEvmChainId(provider);
  }
  return actual;
}
