import { NotSentError } from '../errors.ts';
import type {
  StandardConnectFeature,
  StandardEventsFeature,
  StandardFamily,
  WalletStandardAccount,
  WalletStandardWallet,
} from './types.ts';

export function accountsOf(
  { accounts }: Pick<WalletStandardWallet, 'accounts'>,
  family: StandardFamily,
): readonly WalletStandardAccount[] {
  return accounts.filter(({ chains }) => chains.some((chain) => chain.startsWith(`${family}:`)));
}

export async function openAccounts(
  wallet: WalletStandardWallet,
  family: StandardFamily,
): Promise<readonly [WalletStandardAccount, ...WalletStandardAccount[]]> {
  const feature = wallet.features['standard:connect'] as StandardConnectFeature | undefined;
  const [first, ...others] = accountsOf(feature === undefined ? wallet : await feature.connect(), family);
  if (first === undefined) throw new NotSentError('no-account', `${wallet.name} opened no account.`);
  return [first, ...others];
}

/** Fails rather than signing with another account, which would spend money the user didn't mean to spend. */
export async function accountToSign(
  wallet: WalletStandardWallet,
  family: StandardFamily,
  address: string | undefined,
): Promise<WalletStandardAccount> {
  const isAsked = (account: WalletStandardAccount): boolean =>
    address === undefined || isSameAddress(account.address, address);
  const account =
    accountsOf(wallet, family).find(isAsked) ?? (await openAccounts(wallet, family)).find(isAsked);
  if (account === undefined) {
    throw new NotSentError('no-account', `${wallet.name} has not opened the account ${String(address)}.`);
  }
  return account;
}

export interface AccountWatcher {
  readonly watchAccounts?: (onChange: (addresses: readonly string[]) => void) => () => void;
}

export function watchAccounts(wallet: WalletStandardWallet, family: StandardFamily): AccountWatcher {
  const feature = wallet.features['standard:events'] as StandardEventsFeature | undefined;
  if (feature === undefined) return {};
  return {
    watchAccounts: (onChange) =>
      feature.on('change', ({ accounts }) => {
        if (accounts !== undefined) onChange(accountsOf({ accounts }, family).map(({ address }) => address));
      }),
  };
}

/** Hex means the same in both cases, base58 doesn't. */
function isSameAddress(one: string, other: string): boolean {
  return one === other || (one.startsWith('0x') && one.toLowerCase() === other.toLowerCase());
}
