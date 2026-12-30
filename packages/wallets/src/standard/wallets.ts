import { browserWindow } from '../discovery.ts';
import {
  createWalletStore,
  memoizeStorePerWindow,
  type WalletSourceHandle,
  type WalletStore,
} from '../store.ts';
import type { StandardFamily, WalletStandardWallet } from './types.ts';

interface WalletRegistry {
  readonly register: (...wallets: readonly unknown[]) => () => void;
}

type RegisterCallback = (registry: WalletRegistry) => void;

function invokeRegisterCallback(callback: unknown, api: WalletRegistry): void {
  if (typeof callback !== 'function') return;
  try {
    (callback as RegisterCallback)(api);
  } catch {
    // Isolate faulty extensions so one broken wallet cannot block others.
  }
}

function connectStandardWallets<Adapter>(
  family: StandardFamily,
  adapt: (wallet: WalletStandardWallet) => Adapter,
  onWallets: (wallets: readonly Adapter[]) => void,
  win: Window,
): WalletSourceHandle {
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
  const api: WalletRegistry = Object.freeze({ register });
  const onRegister = (event: Event): void => {
    invokeRegisterCallback((event as CustomEvent<unknown>).detail, api);
  };
  const request = (): void => {
    win.dispatchEvent(new CustomEvent<WalletRegistry>('wallet-standard:app-ready', { detail: api }));
  };

  win.addEventListener('wallet-standard:register-wallet', onRegister);
  const legacy = (win.navigator as Navigator & { readonly wallets?: unknown }).wallets;
  if (Array.isArray(legacy)) {
    for (const entry of legacy) invokeRegisterCallback(entry, api);
  }
  request();
  isListening = true;
  tell();

  return {
    stop: () => {
      isListening = false;
      win.removeEventListener('wallet-standard:register-wallet', onRegister);
    },
    request,
  };
}

export function subscribeStandardWallets<Adapter>(
  family: StandardFamily,
  adapt: (wallet: WalletStandardWallet) => Adapter,
  onWallets: (wallets: readonly Adapter[]) => void,
  win = browserWindow(),
): () => void {
  if (win === undefined) return () => undefined;
  return connectStandardWallets(family, adapt, onWallets, win).stop;
}

export function createStandardWalletStore<Adapter>(
  family: StandardFamily,
  adapt: (wallet: WalletStandardWallet) => Adapter,
): (win?: Window) => WalletStore<Adapter> {
  return memoizeStorePerWindow<Adapter>((win) =>
    createWalletStore<Adapter>(
      (emit, targetWin) => connectStandardWallets(family, adapt, emit, targetWin),
      win,
    ),
  );
}

export function familyChains(
  { chains }: Pick<WalletStandardWallet, 'chains'>,
  family: StandardFamily,
): readonly string[] {
  return Object.freeze(chains.filter((chain) => chain.startsWith(`${family}:`)));
}

export function isSingleFamilyWallet(
  { chains }: Pick<WalletStandardWallet, 'chains'>,
  family: StandardFamily,
): boolean {
  return chains.length > 0 && chains.every((chain) => chain.startsWith(`${family}:`));
}

/** An adapter knows which account the user has opened, so a wallet has to keep the same one. */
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
