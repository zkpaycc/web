import type {
  SolanaWalletAdapter,
  SuiWalletAdapter,
  WalletStandardAccount,
  WalletStandardWallet,
} from './types.ts';

export function buildCaip122Message(params: {
  readonly domain: string;
  readonly address: string;
  readonly uri: string;
  readonly chainId: string;
  readonly nonce: string;
  readonly issuedAt?: Date;
  readonly statement?: string;
}): string {
  const issuedAtIso = (params.issuedAt ?? new Date()).toISOString();
  const lines = [
    `${params.domain} wants you to sign in with your account:`,
    params.address,
    '',
  ];
  if (params.statement !== undefined && params.statement.length > 0) {
    lines.push(params.statement, '');
  }
  lines.push(
    `URI: ${params.uri}`,
    'Version: 1',
    `Chain ID: ${params.chainId}`,
    `Nonce: ${params.nonce}`,
    `Issued At: ${issuedAtIso}`,
  );
  return lines.join('\n');
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_LOOKUP: ReadonlyMap<string, number> = new Map(
  Array.from(BASE58_ALPHABET, (ch, idx) => [ch, idx]),
);

export function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let leadingZeros = 0;
  while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) {
    leadingZeros += 1;
  }
  const digits: number[] = [];
  for (let idx = leadingZeros; idx < bytes.length; idx += 1) {
    let carry = bytes[idx] ?? 0;
    for (let j = 0; j < digits.length; j += 1) {
      const val = (digits[j] ?? 0) * 256 + carry;
      digits[j] = val % 58;
      carry = Math.floor(val / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let out = '1'.repeat(leadingZeros);
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    out += BASE58_ALPHABET[digits[i] ?? 0] ?? '';
  }
  return out;
}

export function decodeBase58(encoded: string): Uint8Array {
  if (encoded.length === 0) return new Uint8Array(0);
  let leadingZeros = 0;
  while (leadingZeros < encoded.length && encoded[leadingZeros] === '1') {
    leadingZeros += 1;
  }
  const bytes: number[] = [];
  for (let idx = leadingZeros; idx < encoded.length; idx += 1) {
    const ch = encoded[idx] ?? '';
    const val = BASE58_LOOKUP.get(ch);
    if (val === undefined) {
      throw new RangeError(`Invalid base58 character "${ch}"`);
    }
    let carry = val;
    for (let j = 0; j < bytes.length; j += 1) {
      const acc = (bytes[j] ?? 0) * 58 + carry;
      bytes[j] = acc & 0xff;
      carry = acc >> 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  const out = new Uint8Array(leadingZeros + bytes.length);
  for (let i = 0; i < bytes.length; i += 1) {
    out[leadingZeros + i] = bytes[bytes.length - 1 - i] ?? 0;
  }
  return out;
}

function encodeBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

interface StandardConnectFeature {
  connect(): Promise<{ readonly accounts: readonly WalletStandardAccount[] }>;
}

interface StandardDisconnectFeature {
  disconnect(): Promise<void>;
}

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

type RegisterWalletCallback = (api: {
  readonly register: (...wallets: readonly WalletStandardWallet[]) => () => void;
}) => void;

function isWalletStandardWallet(value: unknown): value is WalletStandardWallet {
  if (typeof value !== 'object' || value === null) return false;
  const w = value as Record<string, unknown>;
  return (
    typeof w['name'] === 'string' &&
    Array.isArray(w['chains']) &&
    typeof w['features'] === 'object' &&
    w['features'] !== null
  );
}

/**
 * Discovers Wallet Standard wallets via `wallet-standard:app-ready` and
 * `wallet-standard:register-wallet` (`WAL-08`, `PAY-11`, `PAY-13`).
 */
export function discoverWalletStandardWallets(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): WalletStandardWallet[] {
  if (win === undefined) return [];
  const found = new Map<string, WalletStandardWallet>();

  const register = (...wallets: readonly WalletStandardWallet[]): (() => void) => {
    for (const wallet of wallets) {
      if (isWalletStandardWallet(wallet)) {
        found.set(wallet.name.toLowerCase(), wallet);
      }
    }
    return () => {
      for (const wallet of wallets) {
        if (isWalletStandardWallet(wallet)) {
          found.delete(wallet.name.toLowerCase());
        }
      }
    };
  };

  const onRegister = (ev: Event): void => {
    const detail = (ev as CustomEvent<RegisterWalletCallback | undefined>).detail;
    if (typeof detail === 'function') {
      detail({ register });
    }
  };

  win.addEventListener('wallet-standard:register-wallet', onRegister);
  win.dispatchEvent(
    new CustomEvent('wallet-standard:app-ready', {
      detail: { register },
      bubbles: false,
      cancelable: false,
    }),
  );
  win.removeEventListener('wallet-standard:register-wallet', onRegister);

  return [...found.values()];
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
  readonly solana?: SolanaWalletAdapter & { readonly isPhantom?: boolean };
  readonly solflare?: SolanaWalletAdapter;
  readonly suiWallet?: SuiWalletAdapter;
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

export async function signSolanaCaip122(
  wallet: SolanaWalletAdapter,
  message: string,
): Promise<{
  readonly signatureBytes: Uint8Array;
  readonly signatureBase58: string;
  readonly signatureBase64: string;
}> {
  if (typeof wallet.signMessage !== 'function') {
    throw new Error(`${wallet.name} does not support off-chain message signing`);
  }
  const encoded = new TextEncoder().encode(message);
  const res = await wallet.signMessage(encoded);
  const sigBytes = res instanceof Uint8Array ? res : res.signature;
  return {
    signatureBytes: sigBytes,
    signatureBase58: encodeBase58(sigBytes),
    signatureBase64: encodeBase64(sigBytes),
  };
}
