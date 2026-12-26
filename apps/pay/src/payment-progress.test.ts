import type { Payment } from '@zkpay/sdk';
import { PAYMENT_STATUSES } from '@zkpay/ui/lib/payment-status';
import { describe, expect, it } from 'vitest';
import { progressOf, type Evidence } from './payment-progress.ts';

const ASKED = 25_000_000n;

function atZkpay(status: string, confirmed = '0', pending = '0', over: Partial<Payment> = {}): Payment {
  return { status, kind: 'single', tolerance_bps: 0, received: { confirmed, pending }, ...over } as Payment;
}

function progress(evidence: Partial<Evidence>): ReturnType<typeof progressOf> {
  return progressOf({ asked: ASKED, payment: null, highestBalance: 0n, ...evidence });
}

describe('progressOf, from what zkpay says', () => {
  it('takes over the status, adds up what has arrived and asks for the rest', () => {
    expect(progress({ payment: atZkpay('partial', '20000000', '4100000') })).toEqual({
      status: 'partial',
      source: 'zkpay',
      received: 24_100_000n,
      missing: 900_000n,
      due: 900_000n,
      controls: 'open',
    });
  });

  it.each([
    ['partial', '20000000', '5000000'],
    ['below_minimum', '400000', '24600000'],
    ['seen', '0', '25000000'],
  ])('asks for nothing more when the rest of a payment that is "%s" is on its way', (status, confirmed, pending) => {
    expect(progress({ payment: atZkpay(status, confirmed, pending) })).toMatchObject({
      status: 'seen',
      missing: 0n,
      controls: 'folded',
    });
  });

  it('asks for the rest when a small payment waits below the minimum', () => {
    expect(progress({ payment: atZkpay('below_minimum', '400000') })).toMatchObject({
      status: 'below_minimum',
      due: 24_600_000n,
      controls: 'open',
    });
  });

  it('asks for the rest before the network has confirmed a payment that is too small', () => {
    expect(progress({ payment: atZkpay('seen', '0', '5000000') })).toMatchObject({
      status: 'partial',
      due: 20_000_000n,
      controls: 'open',
    });
  });

  it("asks for nothing more within the seller's allowance", () => {
    const allowance = { tolerance_bps: 100 };

    expect(progress({ payment: atZkpay('seen', '0', '24750000', allowance) }).missing).toBe(0n);
    expect(progress({ payment: atZkpay('seen', '0', '24749999', allowance) }).missing).toBe(250_001n);
  });

  it('believes zkpay before a balance, which falls back to zero after a forward', () => {
    expect(progress({ payment: atZkpay('paid', '25000000'), highestBalance: 0n }).status).toBe('paid');
    expect(progress({ payment: atZkpay('waiting'), highestBalance: ASKED }).status).toBe('waiting');
  });

  it.each(['paid', 'paid_within_tolerance', 'paid_late', 'overpaid', 'wrong_network', 'held'])(
    'shows no way to pay when the payment is "%s"',
    (status) => {
      expect(progress({ payment: atZkpay(status, '25000000') }).controls).toBe('none');
    },
  );

  it.each(['wrong_asset', 'a_status_from_next_year', 'constructor'])(
    'folds the way to pay away when the payment is "%s", so nobody pays twice by accident',
    (status) => {
      expect(progress({ payment: atZkpay(status) })).toMatchObject({ controls: 'folded', due: ASKED });
    },
  );

  it.each([
    ['takes any amount', undefined, 'single'],
    ['is reusable', ASKED, 'reusable'],
    ['belongs to one customer', ASKED, 'per_customer'],
  ])('keeps the way to pay open on an address that %s, because the last payment may be from anybody', (_name, asked, kind) => {
    const seen = progress({ asked, payment: atZkpay('seen', '0', '5000000', { kind }) });

    expect(seen).toMatchObject({ status: 'arrivals', missing: 0n, due: asked, controls: 'open' });
    expect(progress({ asked, payment: atZkpay('arrivals', '5000000', '0', { kind }) })).toEqual({
      ...seen,
      received: 5_000_000n,
    });
  });

  it.each(['wrong_network', 'wrong_asset', 'held', 'a_status_from_next_year'])(
    'keeps the way to pay open on a reusable address whose last payment is "%s", because it was somebody else\'s',
    (status) => {
      expect(progress({ payment: atZkpay(status, '0', '0', { kind: 'reusable' }) }).controls).toBe('open');
    },
  );

  it('decides for every status whether the payer can still pay', () => {
    const controls = PAYMENT_STATUSES.map((status) => progress({ payment: atZkpay(status) }).controls);

    expect(controls.every((control) => ['open', 'folded', 'none'].includes(control))).toBe(true);
  });
});

describe('progressOf, from the balance alone', () => {
  it.each([
    ['waiting', 0n, ASKED, ASKED, 'open'],
    ['partial', 24_100_000n, 900_000n, 900_000n, 'open'],
    ['seen', ASKED, 0n, ASKED, 'folded'],
    ['seen', 30_000_000n, 0n, ASKED, 'folded'],
  ])('is "%s" at a balance of %i, and never "paid"', (status, highestBalance, missing, due, controls) => {
    expect(progress({ highestBalance })).toEqual({
      status,
      source: 'network',
      received: highestBalance,
      missing,
      due,
      controls,
    });
  });

  it('waits for a payment of any amount until something arrives', () => {
    expect(progress({ asked: undefined })).toMatchObject({ status: 'waiting', due: undefined, controls: 'open' });
    expect(progress({ asked: undefined, highestBalance: 1n })).toMatchObject({ status: 'arrivals', controls: 'open' });
  });
});
