import { NotSentError, beforeSending } from '../errors.ts';
import type { SuiWalletAdapter } from './types.ts';

/** The type of SUI, with or without the zeros that fill up its address. */
const NATIVE_COIN_TYPE = /^0x0*2::sui::SUI$/;

export interface SuiPayerTransferRequest {
  readonly sender: string;
  readonly depositAddress: string;
  readonly amountAtomic: bigint;
  /** The full Move type of a token, or nothing for SUI. */
  readonly coinType?: string;
}

/** Loads the Sui SDK only now, so that a page which sends nothing on Sui never downloads it. */
export async function buildSuiPayerTransferTx({
  sender,
  depositAddress,
  amountAtomic,
  coinType,
}: SuiPayerTransferRequest): Promise<unknown> {
  if (amountAtomic <= 0n) {
    throw new RangeError('Sui transfer amount must be positive');
  }
  const { Transaction, coinWithBalance } = await import('@mysten/sui/transactions');
  const transaction = new Transaction();
  transaction.setSender(sender);
  const [coin] =
    coinType === undefined || NATIVE_COIN_TYPE.test(coinType)
      ? transaction.splitCoins(transaction.gas, [amountAtomic])
      : [coinWithBalance({ balance: amountAtomic, type: coinType })];
  transaction.transferObjects([coin], depositAddress);
  return transaction;
}

export async function sendSuiPayerTransfer({
  wallet,
  chain,
  ...payment
}: Omit<SuiPayerTransferRequest, 'sender'> & {
  readonly wallet: SuiWalletAdapter;
  readonly chain: string;
}): Promise<string> {
  const request = await beforeSending(async () => {
    const [account] = await wallet.connect();
    if (account === undefined) throw new NotSentError('no-account', `${wallet.name} opened no account.`);
    const { address } = account;
    return { address, transaction: await buildSuiPayerTransferTx({ sender: address, ...payment }) };
  });
  return sendSuiSweepTx({ wallet, chain, ...request });
}

export async function sendSuiSweepTx({
  wallet,
  ...request
}: {
  readonly wallet: SuiWalletAdapter;
  readonly chain: string;
  readonly address: string;
  readonly transaction: unknown;
}): Promise<string> {
  const { digest } = await wallet.signAndExecuteTransaction(request);
  return digest;
}
