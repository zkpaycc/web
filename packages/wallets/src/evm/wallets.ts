import { getAddress, type Address } from 'viem';
import { NotSentError, beforeSending } from '../errors.ts';
import { parseChainId, readVerifiedEvmChainId } from './network.ts';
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

export async function readAccounts(
  provider: Eip1193Provider,
  method: 'eth_accounts' | 'eth_requestAccounts',
): Promise<readonly Address[]> {
  const accounts = await provider.request({ method });
  return Array.isArray(accounts)
    ? accounts.filter((account): account is string => typeof account === 'string').map((account) => getAddress(account))
    : [];
}

/** Finds out without asking the user. */
export async function getConnectedEvmWallet(provider: Eip1193Provider): Promise<{
  readonly address: Address;
  readonly chainId: number;
} | null> {
  try {
    const [address] = await readAccounts(provider, 'eth_accounts');
    const chainId = await readVerifiedEvmChainId(provider);
    return address === undefined || chainId === null ? null : { address, chainId };
  } catch {
    return null;
  }
}

export function connectEvmWallet(provider: Eip1193Provider): Promise<{
  readonly address: Address;
  readonly chainId: number;
}> {
  return beforeSending(async () => {
    const [address] = await readAccounts(provider, 'eth_requestAccounts');
    if (address === undefined) throw new NotSentError('no-account', 'Your wallet opened no account.');
    const chainId = parseChainId(await provider.request({ method: 'eth_chainId' }));
    if (chainId === null) throw new Error('Your wallet does not say which network it is on.');
    return { address, chainId };
  });
}

export function watchEvmWalletEvents(
  provider: Eip1193Provider,
  handlers: {
    readonly onAccountsChanged: (accounts: readonly string[]) => void;
    readonly onChainChanged: (chainId: number) => void;
    readonly onDisconnect: () => void;
  },
): () => void {
  if (provider.on === undefined || provider.removeListener === undefined) return () => undefined;
  const listeners = {
    accountsChanged: (accounts: unknown): void => {
      handlers.onAccountsChanged(Array.isArray(accounts) ? accounts.map(String) : []);
    },
    chainChanged: (value: unknown): void => {
      const chainId = parseChainId(value);
      if (chainId !== null) handlers.onChainChanged(chainId);
    },
    disconnect: (): void => {
      handlers.onDisconnect();
    },
  };
  for (const [event, listener] of Object.entries(listeners)) provider.on(event, listener);
  return () => {
    for (const [event, listener] of Object.entries(listeners)) provider.removeListener?.(event, listener);
  };
}
