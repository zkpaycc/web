import { readSetting, saveSetting } from '@zkpay/ui/lib/settings';
import {
  getConnectedEvmWallet,
  getEip6963WalletStore,
  getSolanaWalletStore,
  getSuiWalletStore,
  orderWallets,
  solanaStandardChain,
  supportsSolanaWallet,
  supportsSuiWallet,
  walletPreferenceKey,
  watchEvmWalletEvents,
  type DetectedEvmWallet,
  type Eip1193Provider,
  type SolanaWalletAdapter,
  type SuiWalletAdapter,
  type WalletStore,
} from '@zkpay/wallets';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { PaymentTerms } from '../pipeline.ts';

interface WalletBasics {
  readonly id: string;
  readonly name: string;
  readonly preferenceKey: string;
  readonly icon: string | undefined;
  readonly connection: { readonly address: string; readonly isOnNetwork: boolean } | undefined;
  readonly isSingleFamily?: boolean;
  readonly refresh: () => void;
}

interface EvmWallet extends WalletBasics {
  readonly family: 'eip155';
  readonly provider: Eip1193Provider;
}

interface SolanaWallet extends WalletBasics {
  readonly family: 'solana';
  readonly adapter: SolanaWalletAdapter;
}

interface SuiWallet extends WalletBasics {
  readonly family: 'sui';
  readonly adapter: SuiWalletAdapter;
}

export type BrowserWallet = EvmWallet | SolanaWallet | SuiWallet;

type EvmConnection = Awaited<ReturnType<typeof getConnectedEvmWallet>>;

const EMPTY_WALLETS: readonly never[] = Object.freeze([]);
const EMPTY_STORE: WalletStore<never> = Object.freeze({
  subscribe: () => () => undefined,
  getSnapshot: () => EMPTY_WALLETS,
  read: () => EMPTY_WALLETS,
});

const recentListeners = new Set<() => void>();

function lastWalletKey(family: string): string {
  return `zkpay.lastWallet.${family}`;
}

export function readLastWallet(family: string): string | null {
  return readSetting(lastWalletKey(family));
}

export function rememberWallet(family: string, preferenceKey: string): void {
  saveSetting(lastWalletKey(family), preferenceKey);
  for (const listener of recentListeners) listener();
}

function useRecentWallet(family: string | undefined): string | null {
  const subscribe = useCallback((listener: () => void) => {
    recentListeners.add(listener);
    return () => {
      recentListeners.delete(listener);
    };
  }, []);
  const getSnapshot = useCallback(
    () => (family === undefined ? null : readLastWallet(family)),
    [family],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

const browseListeners = new Set<() => void>();

function lastBrowseWalletKey(family: string): string {
  return `zkpay.lastBrowseWallet.${family}`;
}

export function readLastBrowseWallet(family: string): string | null {
  return readSetting(lastBrowseWalletKey(family));
}

export function rememberBrowseWallet(family: string, id: string): void {
  saveSetting(lastBrowseWalletKey(family), id);
  for (const listener of browseListeners) listener();
}

export function useRecentBrowseWallet(family: string | undefined): string | null {
  const subscribe = useCallback((listener: () => void) => {
    browseListeners.add(listener);
    return () => {
      browseListeners.delete(listener);
    };
  }, []);
  const getSnapshot = useCallback(
    () => (family === undefined ? null : readLastBrowseWallet(family)),
    [family],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

export function evmChainId(caip2: string): number {
  return Number(caip2.slice('eip155:'.length));
}

function useWalletStore<T>(store: WalletStore<T>): readonly T[] {
  const [wallets, setWallets] = useState<readonly T[]>(() => store.getSnapshot());
  // Subscribe before first paint so already-injected wallets appear without a layout shift.
  useLayoutEffect(() => {
    const sync = (): void => {
      setWallets(store.getSnapshot());
    };
    const stop = store.subscribe(sync);
    sync();
    return stop;
  }, [store]);
  return wallets;
}

function useEvmWallets(chainId: number | undefined): readonly EvmWallet[] {
  const store: WalletStore<DetectedEvmWallet> =
    chainId === undefined ? EMPTY_STORE : getEip6963WalletStore();
  const wallets = useWalletStore(store);
  const recentKey = useRecentWallet(chainId === undefined ? undefined : 'eip155');
  const [connections, setConnections] = useState<Readonly<Record<string, EvmConnection>>>({});

  const readConnection = useCallback(async ({ id, provider }: DetectedEvmWallet): Promise<void> => {
    const connection = await getConnectedEvmWallet(provider);
    setConnections((known) => ({ ...known, [id]: connection }));
  }, []);

  useEffect(() => {
    const stops = wallets.map((wallet) => {
      const read = (): void => void readConnection(wallet);
      read();
      return watchEvmWalletEvents(wallet.provider, {
        onAccountsChanged: read,
        onChainChanged: read,
        onDisconnect: read,
      });
    });
    return () => {
      stops.forEach((stop) => {
        stop();
      });
    };
  }, [wallets, readConnection]);

  return useMemo(() => {
    const options = wallets.map((wallet): EvmWallet => {
      const connection = connections[wallet.id];
      return {
        family: 'eip155',
        id: wallet.id,
        name: wallet.name,
        preferenceKey: walletPreferenceKey({ rdns: wallet.rdns, name: wallet.name }),
        icon: wallet.icon,
        connection: connection
          ? { address: connection.address, isOnNetwork: connection.chainId === chainId }
          : undefined,
        provider: wallet.provider,
        refresh: () => void readConnection(wallet),
      };
    });
    return orderWallets(options, { recentKey });
  }, [wallets, connections, chainId, readConnection, recentKey]);
}

function useStandardWallets(
  family: string | undefined,
  caip2: string,
  testnet: boolean,
): readonly BrowserWallet[] {
  const solanaStore: WalletStore<SolanaWalletAdapter> =
    family === 'solana' ? getSolanaWalletStore() : EMPTY_STORE;
  const suiStore: WalletStore<SuiWalletAdapter> =
    family === 'sui' ? getSuiWalletStore() : EMPTY_STORE;
  const solanaRaw = useWalletStore(solanaStore);
  const suiRaw = useWalletStore(suiStore);
  const recentKey = useRecentWallet(family === 'solana' || family === 'sui' ? family : undefined);
  const [, setAccountTick] = useState(0);

  const refresh = useCallback(() => {
    setAccountTick((tick) => tick + 1);
  }, []);

  const solanaAdapters = useMemo(() => {
    if (family !== 'solana') return [];
    const chain = solanaStandardChain(testnet);
    return solanaRaw.filter((adapter) =>
      supportsSolanaWallet(adapter, { purpose: 'pay', chain, caip2 }),
    );
  }, [family, solanaRaw, testnet, caip2]);

  const suiAdapters = useMemo(() => {
    if (family !== 'sui') return [];
    return suiRaw.filter((adapter) => supportsSuiWallet(adapter, { purpose: 'pay', chain: caip2 }));
  }, [family, suiRaw, caip2]);

  useEffect(() => {
    const adapters = family === 'solana' ? solanaAdapters : family === 'sui' ? suiAdapters : [];
    const stops = adapters.map((adapter) => adapter.watchAccounts?.(refresh));
    return () => {
      for (const stop of stops) stop?.();
    };
  }, [family, solanaAdapters, suiAdapters, refresh]);

  if (family === 'solana') {
    const options = solanaAdapters.map(
      (adapter): SolanaWallet => ({
        family: 'solana',
        id: adapter.name,
        name: adapter.name,
        preferenceKey: walletPreferenceKey({ name: adapter.name }),
        icon: adapter.icon,
        isSingleFamily: adapter.isSingleFamily,
        connection: adapter.publicKey
          ? { address: adapter.publicKey.toBase58(), isOnNetwork: true }
          : undefined,
        adapter,
        refresh,
      }),
    );
    return orderWallets(options, { recentKey });
  }
  if (family === 'sui') {
    const options = suiAdapters.map(
      (adapter): SuiWallet => ({
        family: 'sui',
        id: adapter.name,
        name: adapter.name,
        preferenceKey: walletPreferenceKey({ name: adapter.name }),
        icon: adapter.icon,
        isSingleFamily: adapter.isSingleFamily,
        connection: adapter.accounts[0]
          ? { address: adapter.accounts[0].address, isOnNetwork: true }
          : undefined,
        adapter,
        refresh,
      }),
    );
    return orderWallets(options, { recentKey });
  }
  return [];
}

export function useBrowserWallets({ decoded, display }: PaymentTerms): readonly BrowserWallet[] {
  const { familyName: family } = decoded;
  const evmWallets = useEvmWallets(family === 'eip155' ? evmChainId(display.caip2) : undefined);
  const standardWallets = useStandardWallets(family, display.caip2, display.testnet);
  return family === 'eip155' ? evmWallets : standardWallets;
}
