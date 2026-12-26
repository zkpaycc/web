import type { WalletStandardAccount, WalletStandardWallet } from '../src/index.ts';

type Accounts = readonly WalletStandardAccount[];

export interface StandardTestWallet extends WalletStandardWallet {
  readonly moveTo: (accounts: Accounts) => void;
  readonly tell: (change: object) => void;
}

export interface StandardTestWalletOptions {
  readonly name?: string;
  readonly icon?: string;
  readonly chains: readonly string[];
  readonly accounts?: Accounts;
  readonly opens?: () => Promise<Accounts>;
  readonly features?: Readonly<Record<string, unknown>>;
}

export function accountOn(chain: string, address: string): WalletStandardAccount {
  return { address, publicKey: new Uint8Array(32), chains: [chain], features: [] };
}

export function standardTestWallet({
  accounts = [],
  opens,
  features = {},
  ...facts
}: StandardTestWalletOptions): StandardTestWallet {
  const listeners = new Set<(change: object) => void>();
  let current = accounts;
  const tell = (change: object): void => {
    for (const listener of listeners) listener(change);
  };
  return {
    name: 'Test Wallet',
    ...facts,
    get accounts() {
      return current;
    },
    features: {
      'standard:connect': {
        connect: async () => {
          current = (await opens?.()) ?? current;
          return { accounts: current };
        },
      },
      'standard:events': {
        on: (_event: 'change', listener: (change: object) => void) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
      ...features,
    },
    moveTo: (next) => {
      current = next;
      tell({ accounts: next });
    },
    tell,
  };
}
