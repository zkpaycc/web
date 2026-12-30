import type { Snapshot } from '@zkpay/registry';
import { getPublicRpcs } from '@zkpay/registry/public-rpcs';
import { readSetting, saveSetting } from '@zkpay/ui/lib/settings';
import {
  connectEvmWallet,
  describeEvmNetwork,
  getEip6963WalletStore,
  getSolanaWalletStore,
  getSuiWalletStore,
  orderWallets,
  sendEvmPayerTransfer,
  signEvmPersonalMessage,
  signSolanaCaip122,
  subscribeEip6963Wallets,
  supportsSolanaWallet,
  supportsSuiWallet,
  switchOrAddEvmChain,
  walletPreferenceKey,
  watchEvmWalletEvents,
  type DetectedEvmWallet,
  type SolanaWalletAdapter,
  type SuiWalletAdapter,
} from '@zkpay/wallets';
import { useEffect } from 'react';
import { getAddress, type Address } from 'viem';
import type { Family } from './families.ts';

export interface WalletAccount {
  readonly address: string;
  readonly chainId?: number;
  readonly sign: (text: string) => Promise<string>;
}

export interface Transfer {
  readonly network: string;
  readonly asset: string;
  readonly to: string;
  /** In the smallest unit. */
  readonly amount: bigint;
}

export interface Wallet {
  readonly family: Family;
  readonly key: string;
  readonly preferenceKey: string;
  readonly name: string;
  readonly isSingleFamily?: boolean;
  readonly connect: (preferred?: string) => Promise<WalletAccount>;
  readonly switchNetwork?: (network: string, registry: Snapshot) => Promise<void>;
  readonly prepareTransfer?: (
    transfer: Transfer,
    registry: Snapshot,
  ) => Promise<() => Promise<string>>;
}

function lastWalletKey(family: Family): string {
  return `zkpay.lastWallet.${family}`;
}

export function rememberWallet(family: Family, preferenceKey: string): void {
  saveSetting(lastWalletKey(family), preferenceKey);
}

const FINDERS: Readonly<Record<Family, () => readonly Wallet[]>> = {
  eip155: () => getEip6963WalletStore().read().map(evmWallet),
  solana: () =>
    getSolanaWalletStore()
      .read()
      .filter((wallet) => supportsSolanaWallet(wallet, { purpose: 'sign-in' }))
      .map(solanaWallet),
  sui: () =>
    getSuiWalletStore()
      .read()
      .filter((wallet) => supportsSuiWallet(wallet, { purpose: 'sign-in' }))
      .map(suiWallet),
};

export function findWallets(family: Family): readonly Wallet[] {
  return orderWallets(
    FINDERS[family]().map((wallet) => ({ ...wallet, id: wallet.key })),
    { recentKey: readSetting(lastWalletKey(family)) },
  );
}

/** Keeps all family wallet stores active while sign-in is mounted so late-registering extensions are captured. */
export function useWarmWalletStores(): void {
  useEffect(() => {
    const noop = (): void => undefined;
    const stops = [
      getEip6963WalletStore().subscribe(noop),
      getSolanaWalletStore().subscribe(noop),
      getSuiWalletStore().subscribe(noop),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }, []);
}

export function watchWallet(
  { family, key }: Pick<Wallet, 'family' | 'key'>,
  address: string,
  left: () => void,
): () => void {
  if (family !== 'eip155') return () => undefined;
  let stopWatching: () => void = () => undefined;
  const stopSearching = subscribeEip6963Wallets((wallets) => {
    const found = wallets.find(({ rdns }) => rdns === key);
    if (found === undefined) return;
    stopWatching();
    stopWatching = watchEvmAccount(found, address, left);
  });
  return () => {
    stopSearching();
    stopWatching();
  };
}

function watchEvmAccount(
  { provider }: DetectedEvmWallet,
  address: string,
  left: () => void,
): () => void {
  return watchEvmWalletEvents(provider, {
    onAccountsChanged: ([current]) => {
      if (current?.toLowerCase() !== address.toLowerCase()) left();
    },
    onChainChanged: () => {
      // A session is bound to the account alone.
    },
    onDisconnect: left,
  });
}

function evmWallet({ rdns, name, provider }: DetectedEvmWallet): Wallet {
  const switchNetwork = (network: string, registry: Snapshot): Promise<void> => {
    const nodes = getPublicRpcs(network).filter((url) => url.startsWith('https://'));
    const facts = describeEvmNetwork(registry, network, nodes);
    return switchOrAddEvmChain(provider, evmChainId(network), facts);
  };
  return {
    family: 'eip155',
    key: rdns,
    preferenceKey: walletPreferenceKey({ rdns, name }),
    name,
    connect: async () => {
      const { address, chainId } = await connectEvmWallet(provider);
      return {
        address,
        chainId,
        sign: (text) => signEvmPersonalMessage(provider, address, text),
      };
    },
    switchNetwork,
    prepareTransfer: async ({ network, asset, to, amount }, registry) => {
      const tokenAddress = evmTokenIn(asset);
      const { address: from } = await connectEvmWallet(provider);
      await switchNetwork(network, registry);
      const request = {
        chainId: evmChainId(network),
        from,
        depositAddress: getAddress(to),
        amountAtomic: amount,
        tokenAddress,
      };
      return () => sendEvmPayerTransfer(provider, request);
    },
  };
}

export function evmChainId(network: string): number {
  return Number(network.replace('eip155:', ''));
}

function evmTokenIn(asset: string): Address | null {
  if (/^eip155:\d+\/slip44:\d+$/.test(asset)) return null;
  const token = /^eip155:\d+\/erc20:(0x[0-9a-f]{40})$/i.exec(asset)?.[1];
  if (token === undefined) throw new Error("This page can't send this token. Use your wallet.");
  return getAddress(token);
}

function solanaWallet(wallet: SolanaWalletAdapter): Wallet {
  return {
    family: 'solana',
    key: wallet.name,
    preferenceKey: walletPreferenceKey({ name: wallet.name }),
    name: wallet.name,
    isSingleFamily: wallet.isSingleFamily,
    connect: async () => {
      const { publicKey } = await wallet.connect();
      return {
        address: publicKey.toBase58(),
        sign: async (text) => (await signSolanaCaip122(wallet, text)).signatureBase64,
      };
    },
  };
}

function suiWallet(wallet: SuiWalletAdapter): Wallet {
  return {
    family: 'sui',
    key: wallet.name,
    preferenceKey: walletPreferenceKey({ name: wallet.name }),
    name: wallet.name,
    isSingleFamily: wallet.isSingleFamily,
    connect: async (preferred) => {
      const accounts = await wallet.connect();
      const account = accounts.find(({ address }) => address === preferred) ?? accounts[0];
      if (account === undefined) throw new Error(`${wallet.name} opened no account.`);
      const { address } = account;
      return {
        address,
        sign: async (text) => {
          const message = new TextEncoder().encode(text);
          return (await wallet.signPersonalMessage({ message, address })).signature;
        },
      };
    },
  };
}
