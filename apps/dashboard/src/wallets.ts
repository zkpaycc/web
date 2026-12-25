import type { Snapshot } from '@zkpay/registry';
import { getPublicRpcs } from '@zkpay/registry/public-rpcs';
import {
  connectEvmWallet,
  discoverEip6963Wallets,
  discoverSolanaWallets,
  discoverSuiWallets,
  sendEvmPayerTransfer,
  signEvmPersonalMessage,
  signSolanaCaip122,
  subscribeEip6963Wallets,
  switchOrAddEvmChain,
  watchEvmWalletEvents,
  type DetectedEvmWallet,
  type EvmAddChainParams,
  type SolanaWalletAdapter,
  type SuiWalletAdapter,
} from '@zkpay/wallets';
import { getAddress, type Address } from 'viem';
import type { Family } from './families.ts';
import { assetsOn, findNetwork } from './payments/registry.ts';

export interface WalletAccount {
  readonly address: string;
  /** The network an EVM wallet is on. */
  readonly chainId?: number;
  /** The signature of the text, as the API takes it for the family. */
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
  /** Finds the same wallet again after the page was loaded again. */
  readonly key: string;
  readonly name: string;
  /** Opens the wallet. It gives `preferred` if that account is open to the dashboard. */
  readonly connect: (preferred?: string) => Promise<WalletAccount>;
  /** Only EVM wallets are on one network at a time. */
  readonly switchNetwork?: (network: string, registry: Snapshot) => Promise<void>;
  /**
   * Brings the wallet to the network of the transfer. Nothing is sent until the returned function is
   * called. Only EVM wallets have it.
   */
  readonly prepareTransfer?: (
    transfer: Transfer,
    registry: Snapshot,
  ) => Promise<() => Promise<string>>;
}

const FINDERS: Readonly<Record<Family, () => readonly Wallet[]>> = {
  eip155: () => discoverEip6963Wallets().map(evmWallet),
  solana: () => discoverSolanaWallets().map(solanaWallet),
  sui: () => discoverSuiWallets().map(suiWallet),
};

export function findWallets(family: Family): readonly Wallet[] {
  return FINDERS[family]();
}

/** Tells when an EVM wallet leaves the account. Solana and Sui wallets are not watched yet. */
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
  const switchNetwork = (network: string, registry: Snapshot): Promise<void> =>
    switchOrAddEvmChain(provider, evmChainId(network), factsToAddChain(registry, network));
  return {
    family: 'eip155',
    key: rdns,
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

function evmChainId(network: string): number {
  return Number(network.replace('eip155:', ''));
}

/** `null` is the native coin of the network. */
function evmTokenIn(asset: string): Address | null {
  if (/^eip155:\d+\/slip44:\d+$/.test(asset)) return null;
  const token = /^eip155:\d+\/erc20:(0x[0-9a-f]{40})$/i.exec(asset)?.[1];
  if (token === undefined) throw new Error("This page can't send this token. Use your wallet.");
  return getAddress(token);
}

function factsToAddChain(registry: Snapshot, caip2: string): EvmAddChainParams | undefined {
  const network = findNetwork(registry, caip2);
  const coin = assetsOn(registry, caip2).find(({ standard }) => standard === 'native');
  if (network === undefined || coin === undefined) return undefined;
  const { symbol, decimals, name = symbol } = coin;
  return {
    chainName: network.name,
    nativeCurrency: { name, symbol, decimals },
    rpcUrls: getPublicRpcs(caip2).filter((url) => url.startsWith('https://')),
    blockExplorerUrls: network.explorers.map(({ base }) => base),
  };
}

function solanaWallet(wallet: SolanaWalletAdapter): Wallet {
  return {
    family: 'solana',
    key: wallet.name,
    name: wallet.name,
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
    name: wallet.name,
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
