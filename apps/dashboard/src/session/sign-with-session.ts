import { shortAddress } from '../accounts.ts';
import { isDeclined } from '../error-message.ts';
import { isSameAddress } from '../families.ts';
import { findWallets } from '../wallets.ts';
import type { Session } from './session.ts';

/** Signs with the wallet and the account that signed in, and with no other. */
export async function signWithSessionWallet(
  { family, walletKey, address }: Session,
  text: string,
): Promise<string> {
  const wallet = findWallets(family).find(({ key }) => key === walletKey);
  if (wallet === undefined) {
    throw new Error("The wallet you signed in with isn't there. Open it, then reload this page.");
  }
  try {
    const account = await wallet.connect(address);
    if (!isSameAddress(family, account.address, address)) {
      throw new Error(`Your wallet is on another account. Switch it to ${shortAddress(address)}.`);
    }
    return await account.sign(text);
  } catch (error) {
    if (!isDeclined(error)) throw error;
    throw new Error('You declined it in your wallet. Nothing was changed.', { cause: error });
  }
}
