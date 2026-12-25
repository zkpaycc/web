import { currentWallets, iconOf } from '../discovery.ts';
import { NotSentError, beforeSending, whileSending } from '../errors.ts';
import { accountToSign, accountsOf, openAccounts, watchAccounts } from '../standard/accounts.ts';
import type {
  StandardDisconnectFeature,
  WalletStandardAccount,
  WalletStandardWallet,
} from '../standard/types.ts';
import { adapterPerWallet, subscribeStandardWallets } from '../standard/wallets.ts';
import type { SuiWalletAdapter } from './types.ts';

interface SuiFeatures {
  readonly 'standard:disconnect'?: StandardDisconnectFeature;
  readonly 'sui:signPersonalMessage'?: {
    signPersonalMessage(input: {
      readonly account: WalletStandardAccount;
      readonly message: Uint8Array;
    }): Promise<{ readonly signature: string }>;
  };
  readonly 'sui:signAndExecuteTransaction'?: {
    signAndExecuteTransaction(input: {
      readonly account: WalletStandardAccount;
      readonly transaction: unknown;
      readonly chain: string;
    }): Promise<{ readonly digest: string }>;
  };
}

export function subscribeSuiWallets(
  onWallets: (wallets: readonly SuiWalletAdapter[]) => void,
  win?: Window,
): () => void {
  return subscribeStandardWallets('sui', adapterOf, onWallets, win);
}

export function discoverSuiWallets(win?: Window): readonly SuiWalletAdapter[] {
  return currentWallets(subscribeSuiWallets, win);
}

const adapterOf = adapterPerWallet((wallet): SuiWalletAdapter => {
  const {
    'standard:disconnect': disconnectFeature,
    'sui:signPersonalMessage': messageFeature,
    'sui:signAndExecuteTransaction': sendFeature,
  } = wallet.features as SuiFeatures;

  return {
    name: wallet.name,
    ...iconOf(wallet.icon),
    get accounts() {
      return accountsOf(wallet, 'sui').map(addressOnly);
    },
    connect: async () => (await beforeSending(() => openAccounts(wallet, 'sui'))).map(addressOnly),
    ...(disconnectFeature && { disconnect: () => disconnectFeature.disconnect() }),
    ...watchAccounts(wallet, 'sui'),
    signPersonalMessage: ({ message, address }) =>
      beforeSending(async () => {
        const feature = required(wallet, messageFeature);
        const account = await accountToSign(wallet, 'sui', address);
        const { signature } = await feature.signPersonalMessage({ account, message });
        return { signature };
      }),
    signAndExecuteTransaction: async ({ transaction, chain, address }) => {
      const feature = required(wallet, sendFeature);
      const account = await beforeSending(() => accountToSign(wallet, 'sui', address));
      const { digest } = await whileSending(() =>
        feature.signAndExecuteTransaction({ account, transaction, chain }),
      );
      return { digest };
    },
  };
});

function addressOnly({ address }: WalletStandardAccount): { readonly address: string } {
  return { address };
}

function required<T>({ name }: WalletStandardWallet, feature: T | undefined): T {
  if (feature === undefined) throw new NotSentError('unsupported', `${name} can't sign this on Sui.`);
  return feature;
}
