import { beforeAll, describe, expect, it } from 'vitest';
import { CUSTOMER, ownerBlock, paymentWith, transferOf } from '../../test/payments.ts';
import type { Payment, Transfer } from '../api/types.ts';
import { isRefunded, refundableTransfers } from './refundable.ts';

describe('refundableTransfers', () => {
  let asked: Payment;

  beforeAll(async () => {
    asked = await paymentWith({ amount: '25000000' });
  });

  function received(confirmed: string, ...transfers: readonly Transfer[]): Payment {
    return { ...asked, received: { confirmed, pending: '0' }, transfers: [...transfers] };
  }

  it('fills in what one transfer brought, and who sent it', () => {
    const payment = received('10000000', transferOf(asked, '10000000'));

    expect(refundableTransfers(payment)).toEqual([
      {
        txHash: `0x${'11'.repeat(32)}`,
        network: asked.network,
        asset: asked.asset,
        from: CUSTOMER,
        limit: 10000000n,
        suggested: 10000000n,
      },
    ]);
  });

  it('suggests only the excess of an overpaid payment', () => {
    const payment = received('30000000', transferOf(asked, '30000000'));

    expect(refundableTransfers(payment)).toMatchObject([{ limit: 30000000n, suggested: 5000000n }]);
  });

  it('suggests no more than the transfer itself brought', () => {
    const payment = received(
      '45000000',
      transferOf(asked, '35000000'),
      transferOf(asked, '10000000'),
    );

    expect(refundableTransfers(payment)).toMatchObject([
      { limit: 35000000n, suggested: 20000000n },
      { limit: 10000000n, suggested: 10000000n },
    ]);
  });

  it('gives back another token in full, on the network where it arrived', () => {
    const payment = received(
      '30000000',
      transferOf(asked, '30000000'),
      transferOf(asked, '7', { match: 'wrong_network', network: 'eip155:8453', asset: 'eip155:8453/slip44:60' }),
    );

    expect(refundableTransfers(payment)[1]).toMatchObject({
      network: 'eip155:8453',
      asset: 'eip155:8453/slip44:60',
      suggested: 7n,
    });
  });

  it('leaves out a transfer that is not final', () => {
    const payment = received('0', transferOf(asked, '25000000', { status: 'detected' }));

    expect(refundableTransfers(payment)).toEqual([]);
  });

  it('names no sender when the network does not tell', () => {
    const payment = received('1', transferOf(asked, '1', { from: null }));

    expect(refundableTransfers(payment)[0]?.from).toBeUndefined();
  });
});

describe('isRefunded', () => {
  it.each([
    [{ resolution: 'refunded', refund_tx_hash: null }, true],
    [{ resolution: null, refund_tx_hash: '0x1' }, true],
    [{ resolution: 'marked_paid', refund_tx_hash: null }, false],
  ])('for %o is %s', async (owner, answer) => {
    const payment = await paymentWith();

    expect(isRefunded({ ...payment, owner: ownerBlock(owner) })).toBe(answer);
    expect(isRefunded(payment)).toBe(false);
  });
});
