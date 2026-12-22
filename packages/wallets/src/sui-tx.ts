import { SUI_NATIVE_COIN_TYPE } from '@zkpay/family-sui';
import type { SuiWalletAdapter } from './types.ts';

export interface SuiPayerTransferRequest {
  readonly sender: string;
  readonly depositAddress: string;
  readonly amountAtomic: bigint;
  /** Coin type (`0x2::sui::SUI` for native SUI, or full Move coin type for USDC/custom tokens). */
  readonly coinType?: string;
}

function isNativeSuiCoinType(coinType: string | undefined): boolean {
  if (coinType === undefined || coinType.length === 0) return true;
  const normalized = coinType.trim().toLowerCase();
  return (
    normalized === '0x2::sui::sui' ||
    normalized === '0x0000000000000000000000000000000000000000000000000000000000000002::sui::sui' ||
    normalized === SUI_NATIVE_COIN_TYPE.toLowerCase()
  );
}

/**
 * Builds a strictly transfer-only Sui PTB (`D-71`, `PAY-13`) using dynamic import of
 * `@mysten/sui/transactions` so base checkout routes never pull Sui SDK into initial JS.
 */
export async function buildSuiPayerTransferTx(req: SuiPayerTransferRequest): Promise<unknown> {
  if (req.amountAtomic <= 0n) {
    throw new RangeError('Sui transfer amount must be positive');
  }
  const { Transaction, coinWithBalance } = await import('@mysten/sui/transactions');
  const tx = new Transaction();
  tx.setSender(req.sender);

  if (isNativeSuiCoinType(req.coinType)) {
    const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(req.amountAtomic)]);
    tx.transferObjects([coin], tx.pure.address(req.depositAddress));
  } else {
    const coin = coinWithBalance({
      balance: req.amountAtomic,
      type: req.coinType as string,
    });
    tx.transferObjects([coin], tx.pure.address(req.depositAddress));
  }

  return tx;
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
