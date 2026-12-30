import { iconOf } from '../discovery.ts';
import { beforeSending, whileSending } from '../errors.ts';
import { accountToSign, accountsOf, openAccounts, watchAccounts } from '../standard/accounts.ts';
import type {
  StandardDisconnectFeature,
  WalletPurpose,
  WalletStandardAccount,
  WalletStandardWallet,
} from '../standard/types.ts';
import {
  adapterPerWallet,
  createStandardWalletStore,
  familyChains,
  isSingleFamilyWallet,
  subscribeStandardWallets,
} from '../standard/wallets.ts';
import { encodeBase58 } from './base58.ts';
import type { SolanaWalletAdapter } from './types.ts';

interface TransactionInput {
  readonly account: WalletStandardAccount;
  readonly transaction: Uint8Array;
  readonly chain?: string;
}

interface SolanaFeatures {
  readonly 'standard:connect'?: { connect?: unknown };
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

export function solanaStandardChain(testnet: boolean): 'solana:mainnet' | 'solana:devnet' {
  return testnet ? 'solana:devnet' : 'solana:mainnet';
}

const adapterOf = adapterPerWallet((wallet): SolanaWalletAdapter => {
  const {
    'standard:connect': connectFeature,
    'standard:disconnect': disconnectFeature,
    'solana:signMessage': messageFeature,
    'solana:signTransaction': signFeature,
    'solana:signAndSendTransaction': sendFeature,
  } = wallet.features as SolanaFeatures;
  const canConnect =
    typeof connectFeature?.connect === 'function' || accountsOf(wallet, 'solana').length > 0;
  let opened: string | undefined;
  const signer = (address = opened): Promise<WalletStandardAccount> =>
    accountToSign(wallet, 'solana', address);

  return {
    name: wallet.name,
    ...iconOf(wallet.icon),
    chains: familyChains(wallet, 'solana'),
    isSingleFamily: isSingleFamilyWallet(wallet, 'solana'),
    capabilities: Object.freeze({
      canPay:
        canConnect &&
        (typeof signFeature?.signTransaction === 'function' ||
          typeof sendFeature?.signAndSendTransaction === 'function'),
      canSignIn: canConnect && typeof messageFeature?.signMessage === 'function',
    }),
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

export const getSolanaWalletStore = createStandardWalletStore('solana', adapterOf);

export function supportsSolanaWallet(
  wallet: Pick<SolanaWalletAdapter, 'chains' | 'capabilities'>,
  options: { readonly purpose: WalletPurpose; readonly chain?: string; readonly caip2?: string },
): boolean {
  const capable =
    options.purpose === 'pay' ? wallet.capabilities.canPay : wallet.capabilities.canSignIn;
  if (!capable) return false;
  if (options.chain !== undefined || options.caip2 !== undefined) {
    const matchesChain = options.chain !== undefined && wallet.chains.includes(options.chain);
    const matchesCaip2 = options.caip2 !== undefined && wallet.chains.includes(options.caip2);
    if (!matchesChain && !matchesCaip2) return false;
  }
  return true;
}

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
