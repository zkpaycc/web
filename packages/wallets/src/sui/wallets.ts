import type {
  StandardConnectFeature,
  StandardDisconnectFeature,
  WalletStandardAccount,
  WalletStandardWallet,
} from '../standard/types.ts';
import { discoverWalletStandardWallets } from '../standard/wallets.ts';
import type { SuiWalletAdapter } from './types.ts';

interface SuiSignPersonalMessageFeature {
  signPersonalMessage(input: {
    readonly message: Uint8Array;
    readonly account: WalletStandardAccount;
  }): Promise<{ readonly signature: string }>;
}

interface SuiSignAndExecuteTransactionFeature {
  signAndExecuteTransaction(input: {
    readonly transaction: unknown;
    readonly account: WalletStandardAccount;
    readonly chain: string;
  }): Promise<{ readonly digest: string }>;
}

function wrapSuiStandardWallet(wallet: WalletStandardWallet): SuiWalletAdapter {
  const connectFeature = wallet.features['standard:connect'] as StandardConnectFeature | undefined;
  const disconnectFeature = wallet.features['standard:disconnect'] as StandardDisconnectFeature | undefined;
  const signPersonalFeature = wallet.features['sui:signPersonalMessage'] as
    | SuiSignPersonalMessageFeature
    | undefined;
  const signAndExecuteFeature = wallet.features['sui:signAndExecuteTransaction'] as
    | SuiSignAndExecuteTransactionFeature
    | undefined;

  let cachedAccounts: readonly WalletStandardAccount[] = wallet.accounts;

  const findAccount = async (address: string): Promise<WalletStandardAccount> => {
    const existing = cachedAccounts.find((a) => a.address.toLowerCase() === address.toLowerCase());
    if (existing !== undefined) return existing;
    if (connectFeature !== undefined) {
      const res = await connectFeature.connect();
      cachedAccounts = res.accounts;
      const connected = cachedAccounts.find((a) => a.address.toLowerCase() === address.toLowerCase());
      if (connected !== undefined) return connected;
    }
    const first = cachedAccounts[0];
    if (first !== undefined) return first;
    throw new Error(`${wallet.name} has no connected Sui account`);
  };

  return {
    name: wallet.name,
    ...(wallet.icon !== undefined ? { icon: wallet.icon } : {}),
    source: 'wallet-standard',
    get accounts() {
      return cachedAccounts.map((a) => ({ address: a.address }));
    },
    async connect() {
      if (connectFeature === undefined) {
        return cachedAccounts.map((a) => ({ address: a.address }));
      }
      const res = await connectFeature.connect();
      cachedAccounts = res.accounts;
      return cachedAccounts.map((a) => ({ address: a.address }));
    },
    ...(disconnectFeature !== undefined
      ? {
          async disconnect() {
            await disconnectFeature.disconnect();
            cachedAccounts = [];
          },
        }
      : {}),
    async signPersonalMessage(input) {
      if (signPersonalFeature === undefined) {
        throw new Error(`${wallet.name} does not support sui:signPersonalMessage`);
      }
      const account = await findAccount(input.address);
      const res = await signPersonalFeature.signPersonalMessage({
        message: input.message,
        account,
      });
      return { signature: res.signature };
    },
    async signAndExecuteTransaction(input) {
      if (signAndExecuteFeature === undefined) {
        throw new Error(`${wallet.name} does not support sui:signAndExecuteTransaction`);
      }
      const account = await findAccount(input.address);
      const res = await signAndExecuteFeature.signAndExecuteTransaction({
        transaction: input.transaction,
        account,
        chain: input.chain,
      });
      return { digest: res.digest };
    },
  };
}

interface GlobalInjectedWallets {
  readonly suiWallet?: SuiWalletAdapter;
}

/**
 * Discovers Sui wallets via Wallet Standard first, gracefully falling back to injected
 * `window.suiWallet` providers (`WAL-08`, `PAY-13`).
 */
export function discoverSuiWallets(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): SuiWalletAdapter[] {
  if (win === undefined) return [];
  const out: SuiWalletAdapter[] = [];
  const seenNames = new Set<string>();

  for (const w of discoverWalletStandardWallets(win)) {
    const isSui =
      w.chains.some((c) => c.startsWith('sui:')) ||
      'sui:signAndExecuteTransaction' in w.features ||
      'sui:signPersonalMessage' in w.features;
    if (!isSui) continue;
    const key = w.name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    out.push(wrapSuiStandardWallet(w));
  }

  const g = win as unknown as GlobalInjectedWallets;
  if (g.suiWallet !== undefined) {
    const injectedName =
      typeof g.suiWallet.name === 'string' && g.suiWallet.name.length > 0
        ? g.suiWallet.name
        : 'Sui Wallet';
    if (!seenNames.has(injectedName.toLowerCase())) {
      seenNames.add(injectedName.toLowerCase());
      out.push({
        ...g.suiWallet,
        name: injectedName,
        source: 'injected',
      });
    }
  }

  return out;
}
