import { createContext, useContext } from 'react';
import type { ApiClient } from '../api/client.ts';
import type { Destination, DestinationChange, Merchant } from '../api/types.ts';
import type { OwnerAction } from '../owner-actions/actions.ts';
import type { Session } from '../session/session.ts';

export interface ActionSignature {
  readonly action_nonce: string;
  readonly action_signature: string;
}

export interface Account {
  readonly client: ApiClient;
  readonly session: Session;
  readonly merchant: Merchant;
  readonly isOwner: boolean;
  /** All of them, retired ones included. */
  readonly destinations: readonly Destination[];
  readonly changes: readonly DestinationChange[];
  readonly reload: () => Promise<void>;
  /** Gives nothing when the owner closes the text instead of signing it. */
  readonly signAsOwner: (action: OwnerAction) => Promise<ActionSignature | undefined>;
}

export const AccountContext = createContext<Account | undefined>(undefined);

export function useAccount(): Account {
  const account = useContext(AccountContext);
  if (account === undefined) throw new Error('useAccount needs an AccountContext around it');
  return account;
}
