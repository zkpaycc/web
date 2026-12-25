import type {
  StandardConnectFeature,
  StandardDisconnectFeature,
  WalletStandardAccount,
  WalletStandardWallet,
} from '../standard/types.ts';
import { discoverWalletStandardWallets } from '../standard/wallets.ts';
import { encodeBase58 } from './base58.ts';
import type { SolanaWalletAdapter } from './types.ts';

interface SolanaSignMessageFeature {
  signMessage(
    ...inputs: readonly { readonly account: WalletStandardAccount; readonly message: Uint8Array }[]
  ): Promise<readonly { readonly signature: Uint8Array }[]>;
}

interface SolanaSignTransactionFeature {
  readonly supportedTransactionVersions?: readonly ('legacy' | number)[];
  signTransaction(
    ...inputs: readonly {
      readonly account: WalletStandardAccount;
      readonly transaction: Uint8Array;
      readonly chain?: string;
    }[]
  ): Promise<readonly { readonly signedTransaction: Uint8Array }[]>;
}

interface SolanaSignAndSendTransactionFeature {
  readonly supportedTransactionVersions?: readonly ('legacy' | number)[];
  signAndSendTransaction(
    ...inputs: readonly {
      readonly account: WalletStandardAccount;
      readonly transaction: Uint8Array;
      readonly chain?: string;
    }[]
  ): Promise<readonly { readonly signature: Uint8Array | string }[]>;
}

function normalizeSolanaTxVersions(
  raw: readonly ('legacy' | number)[] | undefined,
): readonly ('legacy' | 0)[] {
  if (raw === undefined || raw.length === 0) return ['legacy', 0];
  const out: Array<'legacy' | 0> = [];
  for (const v of raw) {
    if (v === 'legacy' || v === 0) {
      if (!out.includes(v)) out.push(v);
    }
  }
  return out.length > 0 ? out : ['legacy'];
}

function wrapSolanaStandardWallet(wallet: WalletStandardWallet): SolanaWalletAdapter {
  const connectFeature = wallet.features['standard:connect'] as StandardConnectFeature | undefined;
  const disconnectFeature = wallet.features['standard:disconnect'] as StandardDisconnectFeature | undefined;
  const signMsgFeature = wallet.features['solana:signMessage'] as SolanaSignMessageFeature | undefined;
  const signTxFeature = wallet.features['solana:signTransaction'] as
    | SolanaSignTransactionFeature
    | undefined;
  const signAndSendFeature = wallet.features['solana:signAndSendTransaction'] as
    | SolanaSignAndSendTransactionFeature
    | undefined;

  let activeAccount: WalletStandardAccount | undefined = wallet.accounts.find((a) =>
    a.chains.some((c) => c.startsWith('solana:')),
  ) ?? wallet.accounts[0];

  const ensureAccount = async (): Promise<WalletStandardAccount> => {
    if (activeAccount !== undefined) return activeAccount;
    if (connectFeature === undefined) {
      throw new Error(`${wallet.name} does not expose standard:connect`);
    }
    const res = await connectFeature.connect();
    const picked =
      res.accounts.find((a) => a.chains.some((c) => c.startsWith('solana:'))) ?? res.accounts[0];
    if (picked === undefined) {
      throw new Error(`${wallet.name} returned no Solana accounts`);
    }
    activeAccount = picked;
    return picked;
  };

  const supportedTransactionVersions = normalizeSolanaTxVersions(
    signTxFeature?.supportedTransactionVersions ?? signAndSendFeature?.supportedTransactionVersions,
  );

  return {
    name: wallet.name,
    ...(wallet.icon !== undefined ? { icon: wallet.icon } : {}),
    source: 'wallet-standard',
    supportedTransactionVersions,
    get publicKey() {
      const acc = activeAccount;
      return acc !== undefined ? { toBase58: () => acc.address } : null;
    },
    async connect() {
      if (connectFeature === undefined) {
        if (activeAccount !== undefined) {
          const addr = activeAccount.address;
          return { publicKey: { toBase58: () => addr } };
        }
        throw new Error(`${wallet.name} does not expose standard:connect`);
      }
      const res = await connectFeature.connect();
      const picked =
        res.accounts.find((a) => a.chains.some((c) => c.startsWith('solana:'))) ?? res.accounts[0];
      if (picked === undefined) {
        throw new Error(`${wallet.name} returned no Solana accounts`);
      }
      activeAccount = picked;
      return { publicKey: { toBase58: () => picked.address } };
    },
    ...(disconnectFeature !== undefined
      ? {
          async disconnect() {
            await disconnectFeature.disconnect();
            activeAccount = undefined;
          },
        }
      : {}),
    ...(signMsgFeature !== undefined
      ? {
          async signMessage(message: Uint8Array) {
            const account = await ensureAccount();
            const outputs = await signMsgFeature.signMessage({ account, message });
            const first = outputs[0];
            if (first === undefined) {
              throw new Error(`${wallet.name} returned no signature`);
            }
            return { signature: first.signature };
          },
        }
      : {}),
    ...(signTxFeature !== undefined
      ? {
          async signTransaction(input: {
            readonly transaction: Uint8Array;
            readonly chain?: string;
          }) {
            const account = await ensureAccount();
            const outputs = await signTxFeature.signTransaction({
              account,
              transaction: input.transaction,
              ...(input.chain !== undefined ? { chain: input.chain } : {}),
            });
            const first = outputs[0];
            if (first === undefined) {
              throw new Error(`${wallet.name} returned no signed transaction`);
            }
            return { signedTransaction: first.signedTransaction };
          },
        }
      : {}),
    ...(signAndSendFeature !== undefined
      ? {
          async signAndSendTransaction(input: {
            readonly transaction: Uint8Array;
            readonly chain?: string;
          }) {
            const account = await ensureAccount();
            const outputs = await signAndSendFeature.signAndSendTransaction({
              account,
              transaction: input.transaction,
              ...(input.chain !== undefined ? { chain: input.chain } : {}),
            });
            const first = outputs[0];
            if (first === undefined) {
              throw new Error(`${wallet.name} returned no transaction signature`);
            }
            const sig =
              typeof first.signature === 'string'
                ? first.signature
                : encodeBase58(first.signature);
            return { signature: sig };
          },
        }
      : {}),
  };
}

interface GlobalInjectedWallets {
  readonly solana?: SolanaWalletAdapter & { readonly isPhantom?: boolean };
  readonly solflare?: SolanaWalletAdapter;
}

/**
 * Discovers Solana wallets via Wallet Standard first, gracefully falling back to injected
 * `window.solana` / `window.solflare` providers (`WAL-08`, `PAY-11`).
 */
export function discoverSolanaWallets(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): SolanaWalletAdapter[] {
  if (win === undefined) return [];
  const out: SolanaWalletAdapter[] = [];
  const seenNames = new Set<string>();

  for (const w of discoverWalletStandardWallets(win)) {
    const isSolana =
      w.chains.some((c) => c.startsWith('solana:')) ||
      'solana:signTransaction' in w.features ||
      'solana:signAndSendTransaction' in w.features;
    if (!isSolana) continue;
    const key = w.name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    out.push(wrapSolanaStandardWallet(w));
  }

  const g = win as unknown as GlobalInjectedWallets;
  if (g.solana !== undefined) {
    const injectedName =
      typeof g.solana.name === 'string' && g.solana.name.length > 0
        ? g.solana.name
        : g.solana.isPhantom === true
          ? 'Phantom'
          : 'Solana Wallet';
    if (!seenNames.has(injectedName.toLowerCase())) {
      seenNames.add(injectedName.toLowerCase());
      out.push({
        ...g.solana,
        name: injectedName,
        source: 'injected',
        supportedTransactionVersions: g.solana.supportedTransactionVersions ?? ['legacy', 0],
      });
    }
  }
  if (g.solflare !== undefined && g.solflare !== g.solana) {
    const injectedName =
      typeof g.solflare.name === 'string' && g.solflare.name.length > 0
        ? g.solflare.name
        : 'Solflare';
    if (!seenNames.has(injectedName.toLowerCase())) {
      seenNames.add(injectedName.toLowerCase());
      out.push({
        ...g.solflare,
        name: injectedName,
        source: 'injected',
        supportedTransactionVersions: g.solflare.supportedTransactionVersions ?? ['legacy', 0],
      });
    }
  }

  return out;
}
