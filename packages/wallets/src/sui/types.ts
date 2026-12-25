export interface SuiWalletAdapter {
  readonly name: string;
  readonly icon?: string;
  readonly accounts: ReadonlyArray<{ readonly address: string }>;
  connect(): Promise<ReadonlyArray<{ readonly address: string }>>;
  disconnect?(): Promise<void>;
  signPersonalMessage(input: {
    readonly message: Uint8Array;
    readonly address: string;
  }): Promise<{ readonly signature: string }>;
  signAndExecuteTransaction(input: {
    readonly transaction: unknown;
    readonly chain: string;
    readonly address: string;
  }): Promise<{ readonly digest: string }>;
  /** Tells the open accounts whenever they change. Missing when the wallet has no events. */
  watchAccounts?(onChange: (addresses: readonly string[]) => void): () => void;
}
