import { getAddress, type Address } from 'viem';
import { browserWindow, iconOf } from '../discovery.ts';
import { NotSentError, beforeSending } from '../errors.ts';
import { createWalletStore, memoizeStorePerWindow } from '../store.ts';
import { parseChainId, readVerifiedEvmChainId } from './network.ts';
import type { DetectedEvmWallet, Eip1193Provider, Eip6963ProviderDetail } from './types.ts';

export function subscribeEip6963Wallets(
  onWallets: (wallets: readonly DetectedEvmWallet[]) => void,
  win = browserWindow(),
): () => void {
  if (win === undefined) return () => undefined;
  const announced = new Map<string, DetectedEvmWallet>();
  let isListening = false;

  const tell = (): void => {
    if (isListening) onWallets(announced.size > 0 ? [...announced.values()] : injectedWallets(win));
  };
  const onAnnounce = (event: Event): void => {
    const wallet = announcedWallet((event as CustomEvent<unknown>).detail);
    if (wallet === undefined || announced.get(wallet.id)?.provider === wallet.provider) return;
    announced.set(wallet.id, wallet);
    tell();
  };

  const onInitialized = (): void => {
    win.dispatchEvent(new Event('eip6963:requestProvider'));
    tell();
  };

  win.addEventListener('eip6963:announceProvider', onAnnounce);
  win.addEventListener('ethereum#initialized', onInitialized);
  win.dispatchEvent(new Event('eip6963:requestProvider'));
  isListening = true;
  tell();

  return () => {
    win.removeEventListener('eip6963:announceProvider', onAnnounce);
    win.removeEventListener('ethereum#initialized', onInitialized);
  };
}

export const getEip6963WalletStore = memoizeStorePerWindow<DetectedEvmWallet>((win) =>
  createWalletStore<DetectedEvmWallet>(
    (emit, targetWin) => ({
      stop: subscribeEip6963Wallets(emit, targetWin),
      request: () => {
        targetWin.dispatchEvent(new Event('eip6963:requestProvider'));
      },
    }),
    win,
  ),
);

function announcedWallet(detail: unknown): DetectedEvmWallet | undefined {
  const { info, provider } = Object(detail) as Partial<Eip6963ProviderDetail>;
  if (
    info === undefined ||
    provider === undefined ||
    typeof info.uuid !== 'string' ||
    info.uuid.length === 0 ||
    typeof info.name !== 'string' ||
    info.name.trim().length === 0 ||
    typeof info.rdns !== 'string' ||
    typeof provider.request !== 'function'
  ) {
    return undefined;
  }
  const { uuid, name, rdns, icon } = info;
  return { family: 'eip155', id: uuid, name, rdns, ...iconOf(icon), provider };
}

interface InjectedEthereumProvider extends Eip1193Provider {
  readonly isRabby?: boolean;
  readonly isCoinbaseWallet?: boolean;
  readonly isTrust?: boolean;
  readonly isTrustWallet?: boolean;
  readonly isPhantom?: boolean;
  readonly isMetaMask?: boolean;
}

function injectedWalletIdentity(provider: InjectedEthereumProvider): {
  readonly name: string;
  readonly rdns: string;
} {
  if (provider.isRabby === true) return { name: 'Rabby', rdns: 'io.rabby' };
  if (provider.isCoinbaseWallet === true) return { name: 'Base App', rdns: 'com.coinbase.wallet' };
  if (provider.isTrust === true || provider.isTrustWallet === true) {
    return { name: 'Trust Wallet', rdns: 'com.trustwallet.app' };
  }
  if (provider.isPhantom === true) return { name: 'Phantom', rdns: 'app.phantom' };
  if (provider.isMetaMask === true) return { name: 'MetaMask', rdns: 'io.metamask' };
  return { name: 'Browser Wallet', rdns: 'injected.ethereum' };
}

function injectedWallets(win: Window): readonly DetectedEvmWallet[] {
  const { ethereum: provider } = win as {
    readonly ethereum?: InjectedEthereumProvider;
  };
  if (provider === undefined || typeof provider.request !== 'function') return [];
  const facts = injectedWalletIdentity(provider);
  return [{ family: 'eip155', id: 'injected-ethereum', ...facts, provider }];
}

export async function readAccounts(
  provider: Eip1193Provider,
  method: 'eth_accounts' | 'eth_requestAccounts',
): Promise<readonly Address[]> {
  const accounts = await provider.request({ method });
  return Array.isArray(accounts)
    ? accounts
        .filter((account): account is string => typeof account === 'string')
        .map((account) => getAddress(account))
    : [];
}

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
