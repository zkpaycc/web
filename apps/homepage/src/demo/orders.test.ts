// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { describeOrder, readReturn, returnUrls, saveOrder, type Stage } from './orders.ts';

const ORDER = {
  reference: 'order-1a2b3c4d',
  paymentId: 'zkpay1example',
  item: 'Studio hoodie',
  price: '19.00',
  network: 'Base Sepolia',
};

const { returnUrl, cancelUrl } = returnUrls('https://zkpay.cc', ORDER.reference);

function comeBackBy(url: string) {
  return readReturn(new URL(url).search);
}

describe('coming back from the checkout', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('finds the order after paying', () => {
    saveOrder(ORDER);

    expect(comeBackBy(returnUrl)).toEqual({
      order: ORDER,
      stage: 'returned',
    });
  });

  it('knows that the customer cancelled', () => {
    saveOrder(ORDER);

    expect(comeBackBy(cancelUrl)).toEqual({
      order: ORDER,
      stage: 'left',
    });
  });

  it.each([
    ['no order in the address', '', JSON.stringify(ORDER)],
    ['an order from another browser', '?order=order-99999999', JSON.stringify(ORDER)],
    ['a stored order that is cut off', `?order=${ORDER.reference}`, '{"reference":'],
    ['a stored order without a payment', `?order=${ORDER.reference}`, JSON.stringify({ ...ORDER, paymentId: undefined })],
  ])('starts with the shop for %s', (_, search, stored) => {
    sessionStorage.setItem(`zkpay.demo.order.${ORDER.reference}`, stored);

    expect(readReturn(search)).toBeUndefined();
  });

  it('still sells when the browser refuses to store anything', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    expect(() => {
      saveOrder(ORDER);
    }).not.toThrow();
  });
});

describe('what the shop says about an order', () => {
  const waiting = { kind: 'single', amount: '5000000', amount_status: 'waiting', received: { confirmed: '0', pending: '0' } };
  const seen = { ...waiting, received: { confirmed: '0', pending: '5000000' } };
  const paid = { ...waiting, amount_status: 'paid', received: { confirmed: '5000000', pending: '0' } };

  it.each<[Stage, typeof waiting | undefined, string]>([
    ['paying', undefined, 'The checkout is open'],
    ['paying', waiting, 'The checkout is open'],
    ['left', waiting, 'You left the checkout'],
    ['returned', waiting, 'You left the checkout'],
  ])('asks for the money while the customer is %s and nothing has come', (stage, payment, title) => {
    expect(describeOrder(stage, payment)).toMatchObject({ title, needsPayment: true });
  });

  const thanks = {
    title: 'Thank you for your order',
    text: 'The shop ships it when the payment is confirmed.',
    needsPayment: false,
  };

  it.each<Stage>(['paying', 'left', 'returned'])(
    'thanks the customer who is %s once the money is seen, and waits with the shipping',
    (stage) => {
      expect(describeOrder(stage, seen)).toEqual(thanks);
    },
  );

  it('thanks the customer when the checkout has seen the money before the shop has', () => {
    expect(describeOrder('seen', waiting)).toEqual(thanks);
  });

  it('thanks a customer who comes back while the payment is still loading', () => {
    expect(describeOrder('returned', undefined)).toEqual(thanks);
  });

  it('ships when the payment is confirmed', () => {
    expect(describeOrder('left', paid).text).toBe('The payment is confirmed, so the shop can ship it.');
  });
});
