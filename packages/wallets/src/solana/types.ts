export interface SolanaWalletAdapter {
  readonly name: string;
  readonly icon?: string;
  readonly source?: 'wallet-standard' | 'injected';
  readonly supportedTransactionVersions?: readonly ('legacy' | 0)[];
  readonly publicKey?: { toBase58(): string } | null;
  connect(): Promise<{ readonly publicKey: { toBase58(): string } }>;
  disconnect?(): Promise<void>;
  signMessage?(message: Uint8Array): Promise<{ readonly signature: Uint8Array } | Uint8Array>;
  signTransaction?(input: {
    readonly transaction: Uint8Array;
    readonly chain?: string;
  }): Promise<{ readonly signedTransaction: Uint8Array }>;
  signAndSendTransaction?(input: {
    readonly transaction: Uint8Array;
    readonly chain?: string;
  }): Promise<{ readonly signature: string }>;
}
