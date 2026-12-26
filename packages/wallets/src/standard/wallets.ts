import { browserWindow } from '../discovery.ts';
import type { StandardFamily, WalletStandardWallet } from './types.ts';

interface WalletRegistry {
  readonly register: (...wallets: readonly unknown[]) => () => void;
}

export function subscribeStandardWallets<Adapter>(
  family: StandardFamily,
  adapt: (wallet: WalletStandardWallet) => Adapter,
  onWallets: (wallets: readonly Adapter[]) => void,
  win = browserWindow(),
): () => void {
  if (win === undefined) return () => undefined;
  const registered = new Set<WalletStandardWallet>();
  let isListening = false;

  const tell = (): void => {
    if (isListening) onWallets(onePerName(registered).map(adapt));
  };
  const register: WalletRegistry['register'] = (...candidates) => {
    const wallets = candidates.filter(isStandardWallet).filter((wallet) => supports(family, wallet));
    for (const wallet of wallets) registered.add(wallet);
    if (wallets.length > 0) tell();
    return () => {
      for (const wallet of wallets) registered.delete(wallet);
      if (wallets.length > 0) tell();
    };
  };
  const onRegister = (event: Event): void => {
    (event as CustomEvent<(registry: WalletRegistry) => void>).detail({ register });
  };

  win.addEventListener('wallet-standard:register-wallet', onRegister);
  win.dispatchEvent(new CustomEvent<WalletRegistry>('wallet-standard:app-ready', { detail: { register } }));
  isListening = true;
  tell();

  return () => {
    isListening = false;
    win.removeEventListener('wallet-standard:register-wallet', onRegister);
  };
}

/** The same adapter for the same wallet in every list, because it knows which account the user has opened. */
export function adapterPerWallet<Adapter extends object>(
  adapt: (wallet: WalletStandardWallet) => Adapter,
): (wallet: WalletStandardWallet) => Adapter {
  const adapters = new WeakMap<WalletStandardWallet, Adapter>();
  return (wallet) => {
    const adapter = adapters.get(wallet) ?? adapt(wallet);
    adapters.set(wallet, adapter);
    return adapter;
  };
}

function isStandardWallet(value: unknown): value is WalletStandardWallet {
  const { name, chains, accounts, features } = Object(value) as Partial<
    Record<keyof WalletStandardWallet, unknown>
  >;
  return (
    typeof name === 'string' &&
    Array.isArray(chains) &&
    Array.isArray(accounts) &&
    typeof features === 'object' &&
    features !== null
  );
}

function supports(family: StandardFamily, { chains }: { readonly chains: readonly string[] }): boolean {
  return chains.some((chain) => chain.startsWith(`${family}:`));
}

function onePerName(wallets: Iterable<WalletStandardWallet>): readonly WalletStandardWallet[] {
  return [...new Map([...wallets].map((wallet) => [wallet.name.toLowerCase(), wallet])).values()];
}
