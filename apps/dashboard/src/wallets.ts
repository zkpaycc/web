import {
  connectEvmWallet,
  discoverEip6963Wallets,
  discoverSolanaWallets,
  discoverSuiWallets,
  signEvmPersonalMessage,
  signSolanaCaip122,
  watchEvmWalletEvents,
  type DetectedEvmWallet,
  type SolanaWalletAdapter,
  type SuiWalletAdapter,
} from '@zkpay/wallets';
import type { Family } from './families.ts';

export interface WalletAccount {
  readonly address: string;
  /** The network an EVM wallet is on. */
  readonly chainId?: number;
  /** The signature of the text, as the API takes it for the family. */
  readonly sign: (text: string) => Promise<string>;
}

export interface Wallet {
  readonly family: Family;
  /** Finds the same wallet again after the page was loaded again. */
  readonly key: string;
  readonly name: string;
  /** Opens the wallet. It gives `preferred` if that account is open to the dashboard. */
  readonly connect: (preferred?: string) => Promise<WalletAccount>;
  /** Tells when the wallet leaves the account. Solana and Sui wallets are not watched. */
  readonly onLeave: (address: string, left: () => void) => () => void;
}

const FINDERS: Readonly<Record<Family, () => readonly Wallet[]>> = {
  eip155: () => discoverEip6963Wallets().map(evmWallet),
  solana: () => discoverSolanaWallets().map(solanaWallet),
  sui: () => discoverSuiWallets().map(suiWallet),
};

export function findWallets(family: Family): readonly Wallet[] {
  return FINDERS[family]();
}

function evmWallet({ rdns, name, provider }: DetectedEvmWallet): Wallet {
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
    onLeave: (address, left) =>
      watchEvmWalletEvents(provider, {
        onAccountsChanged: ([current]) => {
          if (current?.toLowerCase() !== address.toLowerCase()) left();
        },
        onChainChanged: () => {
          // A session is bound to the account alone.
        },
        onDisconnect: left,
      }),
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
    onLeave: neverTells,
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
    onLeave: neverTells,
  };
}

function neverTells(): () => void {
  return () => undefined;
}
