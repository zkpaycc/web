import { ApiError, type ApiClient } from '../api/client.ts';
import type { Destination, DestinationChange, Merchant } from '../api/types.ts';

export type AccountState =
  /** The wallet has no merchant account, neither its own nor one it works for. */
  | { readonly stage: 'no_account' }
  | {
      readonly stage: 'no_destination' | 'ready';
      readonly merchant: Merchant;
      readonly destinations: readonly Destination[];
      readonly changes: readonly DestinationChange[];
    };

export async function loadAccount(client: ApiClient, signal: AbortSignal): Promise<AccountState> {
  try {
    const [merchant, { data: destinations }, { data: changes }] = await Promise.all([
      client.get('/v2/merchants/me', { signal }),
      client.get('/v2/destinations', { signal }),
      client.get('/v2/destinations/changes', { signal }),
    ]);
    const isNew = merchant.role === 'owner' && destinations.length === 0;
    return { stage: isNew ? 'no_destination' : 'ready', merchant, destinations, changes };
  } catch (error) {
    if (error instanceof ApiError && error.code === 'no_merchant') return { stage: 'no_account' };
    throw error;
  }
}
