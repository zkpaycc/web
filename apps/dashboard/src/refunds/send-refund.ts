import type { Snapshot } from '@zkpay/registry';
import type { ApiClient } from '../api/client.ts';
import type { Payment } from '../api/types.ts';
import { isDeclined, messageOf } from '../error-message.ts';
import type { Wallet } from '../wallets.ts';
import {
  clearRefundRecord,
  readRefundRecord,
  storeRefundRecord,
  type Refund,
} from './refund-record.ts';
import { isRefunded } from './refundable.ts';

interface Sender {
  readonly client: ApiClient;
  readonly registry: Snapshot;
  readonly wallet: Wallet;
}

/** Sends a refund once. From the moment the wallet is asked, only `saveRefund` can finish it. */
export async function sendRefund(
  { client, registry, wallet }: Sender,
  paymentId: string,
  refund: Refund,
): Promise<Payment> {
  if (isRefunded(await client.get('/v2/payments/{id}', { path: { id: paymentId } }))) {
    throw new Error('This payment is already refunded. Reload the page.');
  }
  if (wallet.prepareTransfer === undefined) {
    throw new Error(`${wallet.name} can't send a refund from this page.`);
  }
  const send = await wallet.prepareTransfer(
    { ...refund, amount: BigInt(refund.amount) },
    registry,
  );
  startRecord(paymentId, refund);
  const txHash = await sent(send, paymentId);
  storeRefundRecord(paymentId, { ...refund, txHash });
  return saveRefund(client, paymentId, txHash);
}

function startRecord(paymentId: string, refund: Refund): void {
  if (readRefundRecord(paymentId) !== undefined) {
    throw new Error('A refund of this payment is already under way.');
  }
  try {
    storeRefundRecord(paymentId, refund);
  } catch (cause) {
    throw new Error(
      "This browser can't keep a note of the refund, so nothing was sent. Send it from your wallet, then enter its transaction hash here.",
      { cause },
    );
  }
}

async function sent(send: () => Promise<string>, paymentId: string): Promise<string> {
  try {
    return await send();
  } catch (error) {
    if (!isDeclined(error)) throw error;
    clearRefundRecord(paymentId);
    throw new Error('You declined it in your wallet. Nothing was sent.', { cause: error });
  }
}

/** Tells zkpay the hash of a refund that is already sent. It can be repeated. */
export async function saveRefund(
  client: ApiClient,
  paymentId: string,
  txHash: string,
): Promise<Payment> {
  try {
    const saved = await client.post('/v2/payments/{id}/resolution', {
      path: { id: paymentId },
      body: { resolution: 'refunded', refund_tx_hash: txHash },
    });
    clearRefundRecord(paymentId);
    return saved;
  } catch (cause) {
    throw new Error(`The refund is sent, but zkpay has not saved it yet. ${messageOf(cause)}`, {
      cause,
    });
  }
}
