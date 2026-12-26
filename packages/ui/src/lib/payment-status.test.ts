import { InfoIcon } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { PAYMENT_STATUSES, isPaymentStatus, statusLook } from './payment-status.ts';

describe('statusLook', () => {
  it('gives every status an icon of its own, except for the two ways to be paid in full', () => {
    const icons = PAYMENT_STATUSES.map((status) => statusLook(status).Icon);

    expect(statusLook('paid').Icon).toBe(statusLook('paid_within_tolerance').Icon);
    expect(new Set(icons).size).toBe(PAYMENT_STATUSES.length - 1);
  });

  it.each(['refund_pending', 'constructor', ''])('stays neutral about "%s", which it does not know', (status) => {
    expect(isPaymentStatus(status)).toBe(false);
    expect(statusLook(status)).toEqual({ variant: 'default', Icon: InfoIcon });
  });
});
