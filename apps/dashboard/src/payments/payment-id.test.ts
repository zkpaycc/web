import { decodeId, encodeId, type DecodedId } from '@zkpay/core';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CUSTOMER,
  destinationRow,
  MY_ADDRESSES,
  paymentWith,
  REGISTRY,
} from '../../test/payments.ts';
import type { Payment } from '../api/types.ts';
import { checkPayment, isSameOpenPayment, readPaymentId } from './payment-id.ts';

/** The same id, but it names another contract. */
function withOtherContract(id: string): string {
  const { payload, fields }: DecodedId = decodeId(id);
  const at = indexOfBytes(payload, fields.anchor);
  const changed = Uint8Array.from(payload);
  changed.fill(7, at, at + fields.anchor.length);
  return encodeId(changed);
}

function indexOfBytes(all: Uint8Array, part: Uint8Array): number {
  return all.findIndex((_, at) => part.every((byte, i) => all[at + i] === byte));
}

describe('readPaymentId', () => {
  it.each(['eip155', 'solana', 'sui'] as const)(
    'computes the address of a %s payment from its id alone',
    async (family) => {
      const payment = await paymentWith({ family, amount: '25000000' });

      expect(await readPaymentId(payment.id, REGISTRY)).toEqual({
        id: payment.id,
        family,
        network: payment.network,
        asset: payment.asset,
        amount: 25000000n,
        destination: MY_ADDRESSES[family],
        depositAddress: payment.deposit_address,
      });
    },
  );

  it.each(['eip155', 'solana', 'sui'] as const)(
    'gives no address for a %s id that names another contract',
    async (family) => {
      const { id } = await paymentWith({ family });

      await expect(readPaymentId(withOtherContract(id), REGISTRY)).rejects.toThrow();
    },
  );
});

describe('checkPayment', () => {
  const mine = [destinationRow('eip155', { status: 'retired' })];
  let payment: Payment;

  beforeAll(async () => {
    payment = await paymentWith({ amount: '25000000' });
  });

  it('takes a payment to an address of the merchant, a retired one included', async () => {
    expect(await checkPayment(payment, mine, REGISTRY)).toMatchObject({
      status: 'mine',
      terms: { depositAddress: payment.deposit_address },
    });
  });

  it('refuses a payment to someone else', async () => {
    const foreign = await paymentWith({ destination: CUSTOMER });

    expect(await checkPayment(foreign, mine, REGISTRY)).toEqual({
      status: 'refused',
      reason: `Not your address: it pays ${CUSTOMER}.`,
    });
  });

  it('refuses an id that names another contract, although it pays the merchant', async () => {
    const id = withOtherContract(payment.id);

    expect(await checkPayment({ ...payment, id }, mine, REGISTRY)).toMatchObject({
      status: 'refused',
    });
  });

  it.each([
    ['deposit_address', { deposit_address: CUSTOMER }],
    ['destination', { destination: `eip155:84532:${CUSTOMER}` }],
    ['network', { network: 'eip155:8453' }],
    ['amount', { amount: '1' }],
    ['asset', { asset: 'eip155:84532/slip44:60' }],
  ] as const)('refuses a record with another %s than its id', async (field, change) => {
    const check = await checkPayment({ ...payment, ...change }, mine, REGISTRY);

    expect(check).toMatchObject({
      status: 'refused',
      reason: expect.stringMatching(new RegExp(`^The ${field} should be .+, but zkpay has .+`)) as string,
    });
  });

  it('takes an EVM address in any case', async () => {
    const lowerCase = {
      ...payment,
      deposit_address: payment.deposit_address.toLowerCase(),
      asset: payment.asset.toLowerCase(),
    };

    expect(await checkPayment(lowerCase, mine, REGISTRY)).toMatchObject({ status: 'mine' });
  });
});

describe('isSameOpenPayment', () => {
  it('finds two ids that take any amount of one asset to one address', async () => {
    const [one, other] = await Promise.all([paymentWith(), paymentWith()]);

    expect(
      isSameOpenPayment(
        await readPaymentId(one.id, REGISTRY),
        await readPaymentId(other.id, REGISTRY),
      ),
    ).toBe(true);
  });

  it.each([
    ['asset', { symbol: 'ETH' }],
    ['address', { destination: CUSTOMER }],
    ['amount', { amount: '5' }],
  ])('tells ids with another %s apart', async (_, change) => {
    const [one, other] = await Promise.all([paymentWith(), paymentWith(change)]);

    expect(
      isSameOpenPayment(
        await readPaymentId(one.id, REGISTRY),
        await readPaymentId(other.id, REGISTRY),
      ),
    ).toBe(false);
  });
});
