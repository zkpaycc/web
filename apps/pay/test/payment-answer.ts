import type { Payment } from '@zkpay/sdk';
import { schemeConstants } from '@zkpay/chains/evm';
import type { MintedId } from '@zkpay/sdk/mint';
import { BASE, MERCHANT } from './payments.ts';
import { asksSanctionsList } from './sanctions-list.ts';

const USDC_ON_BASE = `${BASE}/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`;

export function paymentAnswer({ id, digest, ref, deposit }: MintedId, changes: Partial<Payment> = {}): Payment {
  return {
    id,
    digest,
    ref,
    sequence: 1,
    kind: 'single',
    livemode: true,
    network: BASE,
    asset: USDC_ON_BASE,
    scheme: 'eip155/1',
    anchor: `${BASE}:${schemeConstants().factory}`,
    amount: '25000000',
    amount_status: changes.status ?? 'waiting',
    status: 'waiting',
    settlement_status: 'none',
    tolerance_bps: 0,
    checkout_url: `https://pay.zkpay.cc/p/${id}`,
    created_at: '2026-12-01T10:00:00.000Z',
    deposit_address: deposit.address,
    destination: `${BASE}:${MERCHANT}`,
    destination_retired_at: null,
    exceptions: [],
    metadata: {},
    quote_expiry: null,
    received: { confirmed: '0', pending: '0' },
    redirect_url: null,
    cancel_url: null,
    return_on: 'confirmed',
    auto_redirect_seconds: 0,
    settlements: [],
    transfers: [],
    ...changes,
  };
}

type Transfer = Payment['transfers'][number];

export function transferAnswer(amount: string, changes: Partial<Transfer> = {}): Transfer {
  return {
    amount,
    asset: USDC_ON_BASE,
    block_number: '40211455',
    block_time: '2026-12-01T10:05:00.000Z',
    from: `${BASE}:0x70997970C51812dc3A010C7d01b50e0d17dc79C8`,
    match: 'expected',
    network: BASE,
    source: 'log:12',
    status: 'confirmed',
    tx_hash: `0x${'5e'.repeat(32)}`,
    ...changes,
  };
}

type Settlement = Payment['settlements'][number];

export function settlementAnswer(changes: Partial<Settlement> = {}): Settlement {
  return {
    asset: USDC_ON_BASE,
    block_time: '2026-12-01T10:07:00.000Z',
    fee_amount: '125000',
    kind: 'swept',
    merchant_amount: '24875000',
    network: BASE,
    swept_by: null,
    tx_hash: `0x${'7a'.repeat(32)}`,
    ...changes,
  };
}

export const SEEN: Partial<Payment> = {
  status: 'seen',
  received: { confirmed: '0', pending: '25000000' },
  transfers: [transferAnswer('25000000', { status: 'detected' })],
};

export function zkpayKnowing(payment: Payment): typeof fetch {
  return (url, init) => {
    if (asksSanctionsList(init)) return Promise.resolve(Response.json({ result: `0x${'0'.repeat(64)}` }));
    const isAskedFor = (url as string).includes(`/v2/payments/${payment.id}`);
    return Promise.resolve(isAskedFor ? Response.json(payment) : new Response(null, { status: 404 }));
  };
}
