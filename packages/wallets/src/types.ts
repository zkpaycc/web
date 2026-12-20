export type WalletFamily = 'eip155' | 'solana' | 'sui';

export interface Eip1193Provider {
  request(args: { readonly method: string; readonly params?: readonly unknown[] | object }): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
  removeListener?(event: string, listener: (...args: unknown[]) => void): void;
}

export interface Eip6963ProviderInfo {
  readonly uuid: string;
  readonly name: string;
  readonly icon: string;
  readonly rdns: string;
}

export interface Eip6963ProviderDetail {
  readonly info: Eip6963ProviderInfo;
  readonly provider: Eip1193Provider;
}

export interface DetectedEvmWallet {
  readonly family: 'eip155';
  readonly id: string;
  readonly name: string;
  readonly rdns: string;
  readonly icon?: string;
  readonly provider: Eip1193Provider;
}

export interface SolanaWalletAdapter {
  readonly name: string;
  readonly publicKey?: { toBase58(): string } | null;
  connect(): Promise<{ readonly publicKey: { toBase58(): string } }>;
  disconnect?(): Promise<void>;
  signMessage?(message: Uint8Array): Promise<{ readonly signature: Uint8Array } | Uint8Array>;
  signAndSendTransaction?(tx: unknown): Promise<{ readonly signature: string }>;
}

export interface SuiWalletAdapter {
  readonly name: string;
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

export interface ConnectedWalletAccount {
  readonly family: WalletFamily;
  readonly address: string;
  readonly walletName: string;
  readonly chainId?: number;
}
