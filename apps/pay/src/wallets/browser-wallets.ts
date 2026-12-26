import {
  discoverSolanaWallets,
  discoverSuiWallets,
  getConnectedEvmWallet,
  subscribeEip6963Wallets,
  watchEvmWalletEvents,
  type DetectedEvmWallet,
  type Eip1193Provider,
  type SolanaWalletAdapter,
  type SuiWalletAdapter,
} from '@zkpay/wallets';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { PaymentTerms } from '../pipeline.ts';

interface WalletBasics {
  readonly id: string;
  readonly name: string;
  readonly icon: string | undefined;
  readonly connection: { readonly address: string; readonly isOnNetwork: boolean } | undefined;
}

interface EvmWallet extends WalletBasics {
  readonly family: 'eip155';
  readonly provider: Eip1193Provider;
  /** For a wallet that doesn't tell when its connection changes. */
  readonly refresh: () => void;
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

export function evmChainId(caip2: string): number {
  return Number(caip2.slice('eip155:'.length));
}

function useEvmWallets(chainId: number | undefined): readonly EvmWallet[] {
  const [wallets, setWallets] = useState<readonly DetectedEvmWallet[]>([]);
  const [connections, setConnections] = useState<Readonly<Record<string, EvmConnection>>>({});
  const isWanted = chainId !== undefined;

  // Wallets answer at once, so the page can be painted with their buttons in place.
  useLayoutEffect(() => (isWanted ? subscribeEip6963Wallets(setWallets) : undefined), [isWanted]);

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
        icon: wallet.icon,
        connection: connection ? { address: connection.address, isOnNetwork: connection.chainId === chainId } : undefined,
        provider: wallet.provider,
        refresh: () => void readConnection(wallet),
      };
    });
    const isConnected = ({ connection }: EvmWallet): boolean => connection !== undefined;
    return [...options.filter(isConnected), ...options.filter((option) => !isConnected(option))];
  }, [wallets, connections, chainId, readConnection]);
}

function findStandardWallets(family: string | undefined): readonly BrowserWallet[] {
  if (family === 'solana') {
    return discoverSolanaWallets().map((adapter) => ({
      family,
      id: adapter.name,
      name: adapter.name,
      icon: adapter.icon,
      connection: adapter.publicKey ? { address: adapter.publicKey.toBase58(), isOnNetwork: true } : undefined,
      adapter,
    }));
  }
  if (family === 'sui') {
    return discoverSuiWallets().map((adapter) => ({
      family,
      id: adapter.name,
      name: adapter.name,
      icon: adapter.icon,
      connection: adapter.accounts[0] && { address: adapter.accounts[0].address, isOnNetwork: true },
      adapter,
    }));
  }
  return [];
}

export function useBrowserWallets({ decoded, display }: PaymentTerms): readonly BrowserWallet[] {
  const { familyName: family } = decoded;
  const [standardWallets, setStandardWallets] = useState<readonly BrowserWallet[]>([]);
  const evmWallets = useEvmWallets(family === 'eip155' ? evmChainId(display.caip2) : undefined);

  useLayoutEffect(() => {
    setStandardWallets(findStandardWallets(family));
  }, [family]);

  return family === 'eip155' ? evmWallets : standardWallets;
}
