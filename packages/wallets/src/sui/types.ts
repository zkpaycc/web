import type { AccountWatcher } from '../standard/accounts.ts';
import type { WalletCapabilities } from '../standard/types.ts';

export interface SuiWalletAdapter extends AccountWatcher {
  readonly name: string;
  readonly icon?: string;
  readonly chains: readonly string[];
  readonly isSingleFamily: boolean;
  readonly capabilities: WalletCapabilities;
  readonly accounts: ReadonlyArray<{ readonly address: string }>;
  readonly connect: () => Promise<ReadonlyArray<{ readonly address: string }>>;
  readonly disconnect?: () => Promise<void>;
  readonly signPersonalMessage: (input: {
    readonly message: Uint8Array;
    readonly address: string;
  }) => Promise<{ readonly signature: string }>;
  readonly signAndExecuteTransaction: (input: {
    readonly transaction: unknown;
    readonly chain: string;
    readonly address: string;
  }) => Promise<{ readonly digest: string }>;
}
