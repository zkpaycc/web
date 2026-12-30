import type { SolanaWalletAdapter } from '../src/index.ts';
import {
  compileSolanaTransaction,
  decodeSolanaTransaction,
  type SolanaTransaction,
} from '../src/solana/transaction.ts';
import { keyOf, someBytes } from './bytes.ts';

export const PAYER = keyOf(1);
export const SIGNATURE = someBytes(64);

export type Rewrite = (transaction: Uint8Array) => Uint8Array;

export function solanaTestWallet(abilities: Partial<SolanaWalletAdapter> = {}): SolanaWalletAdapter {
  return {
    name: 'Phantom',
    chains: ['solana:mainnet', 'solana:devnet'],
    isSingleFamily: true,
    capabilities: { canPay: true, canSignIn: true },
    supportedTransactionVersions: ['legacy', 0],
    connect: () => Promise.resolve({ publicKey: { toBase58: () => PAYER } }),
    ...abilities,
  };
}

export function signingWallet(rewrite: Rewrite = (same) => same): SolanaWalletAdapter {
  return solanaTestWallet({
    signTransaction: ({ transaction }) =>
      Promise.resolve({ signedTransaction: withSignature(rewrite(transaction)) }),
  });
}

export function rewritten(change: (transaction: SolanaTransaction) => Partial<SolanaTransaction>): Rewrite {
  return (bytes) => {
    const transaction = decodeSolanaTransaction(bytes);
    return compileSolanaTransaction({ ...transaction, ...change(transaction) });
  };
}

export function withSignature(transaction: Uint8Array): Uint8Array {
  return transaction.map((byte, index) => SIGNATURE[index - 1] ?? byte);
}
