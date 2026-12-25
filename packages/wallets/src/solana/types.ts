interface TransactionToSign {
  readonly transaction: Uint8Array;
  readonly chain?: string;
  /** The account that has to sign. By default the one that `connect` has opened. */
  readonly address?: string;
}

export interface SolanaWalletAdapter {
  readonly name: string;
  readonly icon?: string;
  readonly supportedTransactionVersions?: readonly ('legacy' | 0)[];
  readonly publicKey?: { toBase58(): string } | null;
  connect(): Promise<{ readonly publicKey: { toBase58(): string } }>;
  disconnect?(): Promise<void>;
  signMessage?(message: Uint8Array): Promise<{ readonly signature: Uint8Array }>;
  signTransaction?(input: TransactionToSign): Promise<{ readonly signedTransaction: Uint8Array }>;
  signAndSendTransaction?(input: TransactionToSign): Promise<{ readonly signature: string }>;
  /** Tells the open accounts whenever they change. Missing when the wallet has no events. */
  watchAccounts?(onChange: (addresses: readonly string[]) => void): () => void;
}
