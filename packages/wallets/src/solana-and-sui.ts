import type { SolanaWalletAdapter, SuiWalletAdapter } from './types.ts';

/**
 * Builds the canonical CAIP-122 sign-in text shared across Solana and Sui (`AUTH-05`, `D-123`).
 */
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

interface GlobalInjectedWallets {
  readonly solana?: SolanaWalletAdapter & { readonly isPhantom?: boolean };
  readonly solflare?: SolanaWalletAdapter;
  readonly suiWallet?: SuiWalletAdapter;
}

/**
 * Discovers injected Solana wallets (`Phantom`, `Solflare`, or Wallet Standard providers, `WAL-08`).
 */
export function discoverSolanaWallets(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): SolanaWalletAdapter[] {
  if (win === undefined) return [];
  const g = win as unknown as GlobalInjectedWallets;
  const out: SolanaWalletAdapter[] = [];
  if (g.solana !== undefined) {
    out.push(g.solana);
  }
  if (g.solflare !== undefined && g.solflare !== g.solana) {
    out.push(g.solflare);
  }
  return out;
}

/**
 * Discovers injected Sui wallets (`Slush` / Wallet Standard providers, `WAL-08`).
 */
export function discoverSuiWallets(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): SuiWalletAdapter[] {
  if (win === undefined) return [];
  const g = win as unknown as GlobalInjectedWallets;
  return g.suiWallet !== undefined ? [g.suiWallet] : [];
}

/**
 * Encodes a binary signature to Base58 (used by Solana CAIP-122 sign-in).
 */
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const digits = [0];
  for (const byte of bytes) {
    let carry = byte;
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
  let out = '';
  for (const byte of bytes) {
    if (byte === 0) out += '1';
    else break;
  }
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    out += BASE58_ALPHABET[digits[i] ?? 0] ?? '';
  }
  return out;
}

function encodeBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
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
