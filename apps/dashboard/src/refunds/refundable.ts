import type { Payment } from '../api/types.ts';
import { addressOf } from '../accounts.ts';

export interface RefundableTransfer {
  readonly txHash: string;
  readonly network: string;
  readonly asset: string;
  /** The sender, when the network tells who it was. */
  readonly from: string | undefined;
  /** All that arrived with this transfer. A refund never sends more. */
  readonly limit: bigint;
  readonly suggested: bigint;
}

/** The final transfers of a payment. For an overpaid payment only the excess is suggested. */
export function refundableTransfers(payment: Payment): readonly RefundableTransfer[] {
  const excess = excessOf(payment);
  return payment.transfers
    .filter(({ status }) => status === 'confirmed')
    .map(({ tx_hash: txHash, network, asset, from, amount, match }) => {
      const limit = BigInt(amount);
      const isExcess = match === 'expected' && excess > 0n && excess < limit;
      return {
        txHash,
        network,
        asset,
        from: from === null ? undefined : addressOf(from),
        limit,
        suggested: isExcess ? excess : limit,
      };
    });
}

function excessOf({ amount, received }: Payment): bigint {
  return amount === null ? 0n : BigInt(received.confirmed) - BigInt(amount);
}

export function isRefunded({ owner }: Payment): boolean {
  return owner?.resolution === 'refunded' || typeof owner?.refund_tx_hash === 'string';
}
