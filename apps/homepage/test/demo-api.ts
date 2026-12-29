import { decodeId, digest, digestHex, paymentRef } from '@zkpay/core';
import type { Payment } from '@zkpay/sdk';

const NETWORK = 'eip155:84532';
const USDC = `${NETWORK}/erc20:0x036CbD53842c5426634e7929541eC2318f3dCF7e`;

function toHex(bytes: Uint8Array): string {
  return `0x${Buffer.from(bytes).toString('hex')}`;
}

export interface NewPaymentBody {
  readonly id: string;
  readonly deposit_address: string;
  readonly kind?: string;
  readonly redirect_url?: string;
  readonly cancel_url?: string;
  readonly return_on?: string;
}

export function paymentAnswer(request: NewPaymentBody, changes: Partial<Payment> = {}): Payment {
  const { fields, payload, terms } = decodeId(request.id);
  return {
    id: request.id,
    digest: digestHex(payload),
    ref: paymentRef(digest(payload)),
    sequence: 1,
    kind: request.kind ?? (terms.amount === undefined ? 'per_customer' : 'single'),
    livemode: false,
    network: NETWORK,
    asset: USDC,
    scheme: 'eip155/1',
    anchor: `${NETWORK}:${toHex(fields.anchor)}`,
    amount: terms.amount?.toString() ?? null,
    amount_status: 'waiting',
    status: 'waiting',
    settlement_status: 'none',
    tolerance_bps: 0,
    checkout_url: `https://pay.zkpay.cc/p/${request.id}`,
    created_at: '2026-12-01T10:00:00Z',
    deposit_address: request.deposit_address,
    destination: `${NETWORK}:${toHex(fields.destination)}`,
    destination_retired_at: null,
    exceptions: [],
    metadata: {},
    quote_expiry: null,
    received: { confirmed: '0', pending: '0' },
    redirect_url: request.redirect_url ?? null,
    cancel_url: request.cancel_url ?? null,
    return_on: 'confirmed',
    auto_redirect_seconds: 5,
    settlements: [],
    transfers: [],
    ...changes,
  };
}

export function transferAnswer(amount: string, status: string): Payment['transfers'][number] {
  return {
    amount,
    asset: USDC,
    block_number: '40211455',
    block_time: '2026-12-01T10:05:00Z',
    from: null,
    match: 'expected',
    network: NETWORK,
    source: 'log:12',
    status,
    tx_hash: `0x${'5e'.repeat(32)}`,
  };
}
