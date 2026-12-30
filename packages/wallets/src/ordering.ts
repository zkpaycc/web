export interface OrderableWallet {
  readonly id: string;
  readonly name: string;
  readonly preferenceKey: string;
  readonly connection?: { readonly isOnNetwork: boolean } | undefined;
  readonly isSingleFamily?: boolean | undefined;
}

export interface OrderWalletsOptions {
  readonly recentKey?: string | null | undefined;
}

export function walletPreferenceKey(identity: {
  readonly rdns?: string | undefined;
  readonly name: string;
}): string {
  const rdns = identity.rdns?.trim().toLowerCase();
  return rdns !== undefined && rdns !== '' ? rdns : identity.name.trim().toLowerCase();
}

function connectionRank({ connection }: OrderableWallet): number {
  if (connection === undefined) return 2;
  return connection.isOnNetwork ? 0 : 1;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Brand-agnostic wallet ordering:
 * 1. Connected and on the target network
 * 2. Connected on another network
 * 3. User's last-used wallet for this family
 * 4. Single-family Wallet Standard specialization
 * 5. Case-insensitive alphabetical name, then id
 */
export function orderWallets<T extends OrderableWallet>(
  wallets: readonly T[],
  options: OrderWalletsOptions = {},
): readonly T[] {
  const recentKey = options.recentKey?.trim().toLowerCase() || undefined;
  return [...wallets].sort((left, right) => {
    const byConnection = connectionRank(left) - connectionRank(right);
    if (byConnection !== 0) return byConnection;

    if (recentKey !== undefined) {
      const leftRecent = left.preferenceKey.trim().toLowerCase() === recentKey ? 0 : 1;
      const rightRecent = right.preferenceKey.trim().toLowerCase() === recentKey ? 0 : 1;
      if (leftRecent !== rightRecent) return leftRecent - rightRecent;
    }

    const leftSingle = left.isSingleFamily === true ? 0 : 1;
    const rightSingle = right.isSingleFamily === true ? 0 : 1;
    if (leftSingle !== rightSingle) return leftSingle - rightSingle;

    const byName = compareText(left.name.toLowerCase(), right.name.toLowerCase());
    if (byName !== 0) return byName;

    return compareText(left.id, right.id);
  });
}
