import type { AccountWatcher } from '../standard/accounts.ts';
import type { WalletCapabilities } from '../standard/types.ts';

export interface TransactionToSign {
  readonly transaction: Uint8Array;
  readonly chain?: string;
  readonly address?: string;
}

export interface SolanaWalletAdapter extends AccountWatcher {
  readonly name: string;
  readonly icon?: string;
  readonly chains: readonly string[];
  readonly isSingleFamily: boolean;
  readonly capabilities: WalletCapabilities;
  readonly supportedTransactionVersions?: readonly ('legacy' | 0)[];
  readonly publicKey?: { toBase58(): string } | null;
  readonly connect: () => Promise<{ readonly publicKey: { toBase58(): string } }>;
  readonly disconnect?: () => Promise<void>;
  readonly signMessage?: (message: Uint8Array) => Promise<{ readonly signature: Uint8Array }>;
  readonly signTransaction?: (
    input: TransactionToSign,
  ) => Promise<{ readonly signedTransaction: Uint8Array }>;
  readonly signAndSendTransaction?: (input: TransactionToSign) => Promise<{ readonly signature: string }>;
}
