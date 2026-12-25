export interface SuiWalletAdapter {
  readonly name: string;
  readonly icon?: string;
  readonly source?: 'wallet-standard' | 'injected';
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
}
