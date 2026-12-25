import type { DestinationChangeRow } from './api-client.ts';

const FAMILY_NAMES: Readonly<Record<string, string>> = { eip155: 'EVM', solana: 'Solana', sui: 'Sui' };

export function familyName(family: string): string {
  return FAMILY_NAMES[family] ?? family;
}

export function shortAccount(account: string): string {
  const addr = account.split(':').slice(2).join(':') || account;
  return addr.length > 14 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr;
}

/** An address change as `<old> -> <new>`, or the one address that was added or retired. */
export function changedAddresses({ old, new: added }: DestinationChangeRow): string {
  return [old, added]
    .filter((account) => account !== null)
    .map(shortAccount)
    .join(' -> ');
}
