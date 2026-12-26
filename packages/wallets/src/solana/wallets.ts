import { currentWallets, iconOf } from '../discovery.ts';
import { beforeSending, whileSending } from '../errors.ts';
import { accountToSign, accountsOf, openAccounts, watchAccounts } from '../standard/accounts.ts';
import type {
  StandardDisconnectFeature,
  WalletStandardAccount,
  WalletStandardWallet,
} from '../standard/types.ts';
import { adapterPerWallet, subscribeStandardWallets } from '../standard/wallets.ts';
import { encodeBase58 } from './base58.ts';
import type { SolanaWalletAdapter } from './types.ts';

interface TransactionInput {
  readonly account: WalletStandardAccount;
  readonly transaction: Uint8Array;
  readonly chain?: string;
}

interface SolanaFeatures {
  readonly 'standard:disconnect'?: StandardDisconnectFeature;
  readonly 'solana:signMessage'?: {
    signMessage(input: {
      readonly account: WalletStandardAccount;
      readonly message: Uint8Array;
    }): Promise<readonly { readonly signature: Uint8Array }[]>;
  };
  readonly 'solana:signTransaction'?: {
    readonly supportedTransactionVersions?: readonly ('legacy' | number)[];
    signTransaction(input: TransactionInput): Promise<readonly { readonly signedTransaction: Uint8Array }[]>;
  };
  readonly 'solana:signAndSendTransaction'?: {
    readonly supportedTransactionVersions?: readonly ('legacy' | number)[];
    signAndSendTransaction(
      input: TransactionInput,
    ): Promise<readonly { readonly signature: Uint8Array | string }[]>;
  };
}

export function subscribeSolanaWallets(
  onWallets: (wallets: readonly SolanaWalletAdapter[]) => void,
  win?: Window,
): () => void {
  return subscribeStandardWallets('solana', adapterOf, onWallets, win);
}

export function discoverSolanaWallets(win?: Window): readonly SolanaWalletAdapter[] {
  return currentWallets(subscribeSolanaWallets, win);
}

const adapterOf = adapterPerWallet((wallet): SolanaWalletAdapter => {
  const {
    'standard:disconnect': disconnectFeature,
    'solana:signMessage': messageFeature,
    'solana:signTransaction': signFeature,
    'solana:signAndSendTransaction': sendFeature,
  } = wallet.features as SolanaFeatures;
  let opened: string | undefined;
  const signer = (address = opened): Promise<WalletStandardAccount> =>
    accountToSign(wallet, 'solana', address);

  return {
    name: wallet.name,
    ...iconOf(wallet.icon),
    supportedTransactionVersions: versionsOf(signFeature ?? sendFeature),
    get publicKey() {
      const [account] = accountsOf(wallet, 'solana');
      return account === undefined ? null : publicKeyOf(account);
    },
    connect: async () => {
      const [account] = await beforeSending(() => openAccounts(wallet, 'solana'));
      opened = account.address;
      return { publicKey: publicKeyOf(account) };
    },
    ...(disconnectFeature && { disconnect: () => disconnectFeature.disconnect() }),
    ...watchAccounts(wallet, 'solana'),
    ...(messageFeature && {
      signMessage: (message) =>
        beforeSending(async () => {
          const account = await signer();
          return firstAnswer(wallet, await messageFeature.signMessage({ account, message }));
        }),
    }),
    ...(signFeature && {
      signTransaction: ({ address, ...input }) =>
        beforeSending(async () => {
          const account = await signer(address);
          return firstAnswer(wallet, await signFeature.signTransaction({ account, ...input }));
        }),
    }),
    ...(sendFeature && {
      signAndSendTransaction: async ({ address, ...input }) => {
        const account = await beforeSending(() => signer(address));
        const answers = await whileSending(() => sendFeature.signAndSendTransaction({ account, ...input }));
        const { signature } = firstAnswer(wallet, answers);
        return { signature: typeof signature === 'string' ? signature : encodeBase58(signature) };
      },
    }),
  };
});

function publicKeyOf({ address }: WalletStandardAccount): { toBase58(): string } {
  return { toBase58: () => address };
}

function versionsOf(feature: SolanaFeatures['solana:signTransaction' | 'solana:signAndSendTransaction']) {
  const versions = feature?.supportedTransactionVersions ?? ['legacy'];
  return versions.filter((version) => version === 'legacy' || version === 0);
}

function firstAnswer<T>({ name }: WalletStandardWallet, [answer]: readonly T[]): T {
  if (answer === undefined) throw new Error(`${name} gave no answer.`);
  return answer;
}
