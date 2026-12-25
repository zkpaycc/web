import type { Eip1193Provider } from './types.ts';

const CHAIN_SYNC_TIMEOUT_MS = 2_500;
const CHAIN_SYNC_POLL_MS = 100;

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

export class EvmNetworkMismatchError extends Error {
  readonly expectedChainId: number;
  readonly actualChainId: number | null;

  constructor(expectedChainId: number, actualChainId: number | null) {
    super(
      actualChainId === null
        ? `Wallet did not switch to chain ${String(expectedChainId)}. Switch networks in your wallet and try again.`
        : `Wallet is on chain ${String(actualChainId)}, expected chain ${String(expectedChainId)}. Switch networks in your wallet and try again.`,
    );
    this.name = 'EvmNetworkMismatchError';
    this.expectedChainId = expectedChainId;
    this.actualChainId = actualChainId;
  }
}

export function parseChainIdValue(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) {
    return raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^0x[0-9a-f]+$/i.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 16);
      return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 10);
      return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
  }
  return null;
}

function isUnrecognizedChainError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as {
    code?: unknown;
    data?: { originalError?: { code?: unknown } };
    cause?: { code?: unknown };
  };
  return (
    e.code === 4902 ||
    e.data?.originalError?.code === 4902 ||
    e.cause?.code === 4902
  );
}

export async function readVerifiedEvmChainId(provider: Eip1193Provider): Promise<number | null> {
  const rawChainId = await provider.request({ method: 'eth_chainId' });
  const chainId = parseChainIdValue(rawChainId);
  if (chainId === null) return null;

  try {
    const rawNetVersion = await provider.request({ method: 'net_version' });
    const netVersion = parseChainIdValue(rawNetVersion);
    if (netVersion !== null && netVersion !== chainId) {
      return null;
    }
  } catch {
    // Some EIP-1193 providers omit legacy net_version
  }

  return chainId;
}

async function waitForChainSync(
  provider: Eip1193Provider,
  targetChainId: number,
  timeoutMs: number,
): Promise<number | null> {
  const immediate = await readVerifiedEvmChainId(provider);
  if (immediate === targetChainId) return targetChainId;

  const deadline = Date.now() + timeoutMs;
  let lastSeen = immediate;

  while (Date.now() < deadline) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        cleanup();
        resolve();
      }, CHAIN_SYNC_POLL_MS);

      const onChain = (raw: unknown): void => {
        if (parseChainIdValue(raw) === targetChainId) {
          cleanup();
          resolve();
        }
      };

      const cleanup = (): void => {
        clearTimeout(timer);
        provider.removeListener?.('chainChanged', onChain);
      };

      provider.on?.('chainChanged', onChain);
    });

    lastSeen = await readVerifiedEvmChainId(provider);
    if (lastSeen === targetChainId) return targetChainId;
  }

  return lastSeen;
}

export async function switchOrAddEvmChain(
  provider: Eip1193Provider,
  chainId: number,
  addParams?: EvmAddChainParams,
  options?: { readonly syncTimeoutMs?: number },
): Promise<void> {
  const already = await readVerifiedEvmChainId(provider);
  if (already === chainId) return;

  const hexChainId = `0x${chainId.toString(16)}`;
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: hexChainId }],
    });
  } catch (err: unknown) {
    if (isUnrecognizedChainError(err) && addParams !== undefined && addParams.rpcUrls.length > 0) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: hexChainId,
            chainName: addParams.chainName,
            nativeCurrency: addParams.nativeCurrency,
            rpcUrls: [...addParams.rpcUrls],
            ...(addParams.blockExplorerUrls !== undefined && addParams.blockExplorerUrls.length > 0
              ? { blockExplorerUrls: [...addParams.blockExplorerUrls] }
              : {}),
          },
        ],
      });
    } else {
      throw err;
    }
  }

  const synced = await waitForChainSync(
    provider,
    chainId,
    options?.syncTimeoutMs ?? CHAIN_SYNC_TIMEOUT_MS,
  );
  if (synced !== chainId) {
    throw new EvmNetworkMismatchError(chainId, synced);
  }
}
