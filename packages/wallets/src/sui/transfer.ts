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

export async function sendSuiPayerTransfer(params: {
  readonly wallet: SuiWalletAdapter;
  readonly chain: string;
  readonly depositAddress: string;
  readonly amountAtomic: bigint;
  readonly coinType?: string;
}): Promise<string> {
  const accounts = await params.wallet.connect();
  const address = accounts[0]?.address;
  if (address === undefined) {
    throw new Error(`${params.wallet.name} returned no Sui accounts`);
  }
  const transaction = await buildSuiPayerTransferTx({
    sender: address,
    depositAddress: params.depositAddress,
    amountAtomic: params.amountAtomic,
    ...(params.coinType !== undefined ? { coinType: params.coinType } : {}),
  });
  const res = await params.wallet.signAndExecuteTransaction({
    transaction,
    chain: params.chain,
    address,
  });
  return res.digest;
}

export async function sendSuiSweepTx(params: {
  readonly wallet: SuiWalletAdapter;
  readonly chain: string;
  readonly address: string;
  readonly transaction: unknown;
}): Promise<string> {
  const res = await params.wallet.signAndExecuteTransaction({
    transaction: params.transaction,
    chain: params.chain,
    address: params.address,
  });
  return res.digest;
}
