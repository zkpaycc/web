// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readReturn, returnUrl, saveOrder } from './orders.ts';

const ORDER = {
  reference: 'order-1a2b3c4d',
  paymentId: 'zkpay1example',
  item: 'Studio hoodie',
  price: '25.00',
  network: 'Base Sepolia',
};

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

    expect(comeBackBy(returnUrl('https://zkpay.cc', 'order', ORDER.reference))).toEqual({
      order: ORDER,
      isCancelled: false,
    });
  });

  it('knows that the customer cancelled', () => {
    saveOrder(ORDER);

    expect(comeBackBy(returnUrl('https://zkpay.cc', 'cancelled', ORDER.reference))).toEqual({
      order: ORDER,
      isCancelled: true,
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
