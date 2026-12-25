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

export interface StandardConnectFeature {
  connect(): Promise<{ readonly accounts: readonly WalletStandardAccount[] }>;
}

export interface StandardDisconnectFeature {
  disconnect(): Promise<void>;
}
