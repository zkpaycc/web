import { getAddress, type Address } from 'viem';
import { parseChainIdValue, readVerifiedEvmChainId } from './network.ts';
import type { DetectedEvmWallet, Eip1193Provider, Eip6963ProviderDetail } from './types.ts';

function collectInjectedFallback(
  win: Window,
  found: Map<string, DetectedEvmWallet>,
): void {
  if (found.size > 0) return;
  const legacy = (win as unknown as { ethereum?: Eip1193Provider & { isMetaMask?: boolean } }).ethereum;
  if (legacy !== undefined) {
    found.set('injected-ethereum', {
      family: 'eip155',
      id: 'injected-ethereum',
      name: legacy.isMetaMask === true ? 'MetaMask' : 'Browser Wallet',
      rdns: legacy.isMetaMask === true ? 'io.metamask' : 'injected.ethereum',
      provider: legacy,
    });
  }
}

export function discoverEip6963Wallets(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): DetectedEvmWallet[] {
  if (win === undefined) return [];
  const found = new Map<string, DetectedEvmWallet>();

  const onAnnounce = (ev: Event): void => {
    const detail = (ev as CustomEvent<Partial<Eip6963ProviderDetail> | undefined>).detail;
    if (detail?.info === undefined || detail.provider === undefined) return;
    found.set(detail.info.uuid, {
      family: 'eip155',
      id: detail.info.uuid,
      name: detail.info.name,
      rdns: detail.info.rdns,
      ...(detail.info.icon.length > 0 ? { icon: detail.info.icon } : {}),
      provider: detail.provider,
    });
  };

  win.addEventListener('eip6963:announceProvider', onAnnounce);
  win.dispatchEvent(new Event('eip6963:requestProvider'));
  win.removeEventListener('eip6963:announceProvider', onAnnounce);

  collectInjectedFallback(win, found);
  return [...found.values()];
}

export function subscribeEip6963Wallets(
  onWallets: (wallets: readonly DetectedEvmWallet[]) => void,
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): () => void {
  if (win === undefined) return () => {};
  const found = new Map<string, DetectedEvmWallet>();

  const emit = (): void => {
    const snapshot = new Map(found);
    collectInjectedFallback(win, snapshot);
    onWallets([...snapshot.values()]);
  };

  const onAnnounce = (ev: Event): void => {
    const detail = (ev as CustomEvent<Partial<Eip6963ProviderDetail> | undefined>).detail;
    if (detail?.info === undefined || detail.provider === undefined) return;
    found.set(detail.info.uuid, {
      family: 'eip155',
      id: detail.info.uuid,
      name: detail.info.name,
      rdns: detail.info.rdns,
      ...(detail.info.icon.length > 0 ? { icon: detail.info.icon } : {}),
      provider: detail.provider,
    });
    emit();
  };

  win.addEventListener('eip6963:announceProvider', onAnnounce);
  win.dispatchEvent(new Event('eip6963:requestProvider'));
  emit();

  return () => {
    win.removeEventListener('eip6963:announceProvider', onAnnounce);
  };
}

export async function getConnectedEvmWallet(provider: Eip1193Provider): Promise<{
  readonly address: Address;
  readonly chainId: number;
} | null> {
  try {
    const raw = await provider.request({ method: 'eth_accounts' });
    const accounts: readonly string[] = Array.isArray(raw)
      ? raw.filter((item): item is string => typeof item === 'string')
      : [];
    const first = accounts[0];
    if (first === undefined) return null;
    const chainId = await readVerifiedEvmChainId(provider);
    if (chainId === null) return null;
    return {
      address: getAddress(first),
      chainId,
    };
  } catch {
    return null;
  }
}

export async function connectEvmWallet(provider: Eip1193Provider): Promise<{
  readonly address: Address;
  readonly chainId: number;
}> {
  const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as readonly string[];
  const first = accounts[0];
  if (first === undefined) {
    throw new Error('Wallet returned no accounts');
  }
  const chainIdHex = (await provider.request({ method: 'eth_chainId' })) as string;
  const parsed = parseChainIdValue(chainIdHex);
  if (parsed === null) {
    throw new Error('Wallet returned an invalid chain ID');
  }
  return {
    address: getAddress(first),
    chainId: parsed,
  };
}

export function watchEvmWalletEvents(
  provider: Eip1193Provider,
  handlers: {
    readonly onAccountsChanged: (accounts: readonly string[]) => void;
    readonly onChainChanged: (chainId: number) => void;
    readonly onDisconnect: () => void;
  },
): () => void {
  if (typeof provider.on !== 'function' || typeof provider.removeListener !== 'function') {
    return () => {};
  }
  const onAcc = (raw: unknown): void => {
    handlers.onAccountsChanged(Array.isArray(raw) ? raw.map(String) : []);
  };
  const onChain = (raw: unknown): void => {
    const parsed = parseChainIdValue(raw);
    if (parsed !== null) handlers.onChainChanged(parsed);
  };
  const onDisc = (): void => {
    handlers.onDisconnect();
  };

  provider.on('accountsChanged', onAcc);
  provider.on('chainChanged', onChain);
  provider.on('disconnect', onDisc);

  return () => {
    provider.removeListener?.('accountsChanged', onAcc);
    provider.removeListener?.('chainChanged', onChain);
    provider.removeListener?.('disconnect', onDisc);
  };
}
