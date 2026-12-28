import type { DecodedId, VerifiedAnchor } from '@zkpay/core';
import type { Transaction } from '@mysten/sui/transactions';
import { NotSentError, beforeSending } from '../errors.ts';
import type { RpcNodes } from '../rpc-nodes.ts';
import { coinClient, suiNodesOf } from './coins.ts';
import type { SuiWalletAdapter } from './types.ts';

const NATIVE_COIN_TYPE = /^0x0*2::sui::SUI$/;

export interface SuiPayerTransferRequest {
  readonly sender: string;
  readonly depositAddress: string;
  readonly amountAtomic: bigint;
  readonly coinType?: string;
}

/** Loads the Sui SDK only now, so that a page which sends nothing on Sui never downloads it. */
export async function buildSuiPayerTransferTx({
  sender,
  depositAddress,
  amountAtomic,
  coinType,
}: SuiPayerTransferRequest): Promise<Transaction> {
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
  depositAddress,
  amountAtomic,
  coinType,
  ...nodes
}: Omit<SuiPayerTransferRequest, 'sender'> &
  Partial<RpcNodes> & {
    readonly wallet: SuiWalletAdapter;
    readonly chain: string;
  }): Promise<string> {
  const { address, transaction } = await beforeSending(async () => {
    const [account] = await wallet.connect();
    if (account === undefined) throw new NotSentError('no-account', `${wallet.name} opened no account.`);
    const payment = { depositAddress, amountAtomic, ...(coinType !== undefined && { coinType }) };
    const sender = account.address;
    return { address: sender, transaction: await buildSuiPayerTransferTx({ sender, ...payment }) };
  });

  const findCoins = async (): Promise<string> =>
    transaction.toJSON({ client: coinClient(suiNodesOf(chain, nodes)) });
  let json: Promise<string> | undefined;
  const readable = { toJSON: () => (json ??= findCoins()) };
  try {
    return await sendSuiSweepTx({ wallet, chain, address, transaction: readable });
  } catch (error: unknown) {
    // A wallet that got nothing to read has sent nothing, whatever it says itself.
    await beforeSending(() => json);
    throw error;
  }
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

export async function sendSuiAtomicOrPlainPayment({
  wallet,
  chain,
  id,
  anchor,
  amountAtomic,
  fundingMode = 'coin',
  ...nodes
}: Partial<RpcNodes> & {
  readonly wallet: SuiWalletAdapter;
  readonly chain: string;
  readonly id: DecodedId;
  readonly anchor: VerifiedAnchor;
  readonly amountAtomic: bigint;
  readonly fundingMode?: 'coin' | 'balance';
}): Promise<{ readonly digest: string; readonly executionMode: 'direct-settle' | 'plain-transfer' }> {
  const { address, plan } = await beforeSending(async () => {
    const [account] = await wallet.connect();
    if (account === undefined) throw new NotSentError('no-account', `${wallet.name} opened no account.`);
    const { buildSuiPaymentTransaction } = await import('@zkpay/sdk/sui/pay');
    const built = buildSuiPaymentTransaction({
      id,
      anchor,
      sender: account.address,
      amount: amountAtomic,
      fundingMode,
    });
    return { address: account.address, plan: built };
  });

  const findCoins = async (): Promise<string> =>
    plan.transaction.toJSON({ client: coinClient(suiNodesOf(chain, nodes)) });
  let json: Promise<string> | undefined;
  const readable = { toJSON: () => (json ??= findCoins()) };
  try {
    const digest = await sendSuiSweepTx({ wallet, chain, address, transaction: readable });
    return { digest, executionMode: plan.executionMode };
  } catch (error: unknown) {
    await beforeSending(() => json);
    throw error;
  }
}
