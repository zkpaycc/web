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

export interface WalletStandardAccount {
  readonly address: string;
  readonly publicKey: Uint8Array;
  readonly chains: readonly string[];
  readonly features: readonly string[];
}

export interface WalletStandardWallet {
  readonly name: string;
  readonly icon?: string;
  readonly chains: readonly string[];
  readonly accounts: readonly WalletStandardAccount[];
  readonly features: Readonly<Record<string, unknown>>;
}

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

export interface ConnectedWalletAccount {
  readonly family: WalletFamily;
  readonly address: string;
  readonly walletName: string;
  readonly chainId?: number;
}
