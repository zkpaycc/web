import type { PaymentRequest } from '@zkpay/core';
import type { VerifiedPayment } from './address-check.ts';

/** `sui:pay` stays off until a test with a live wallet shows where it leaves the money. */
const SUI_PAY_URI_VERIFIED = false;

type RequestedPayment = Pick<VerifiedPayment, 'adapter' | 'decoded' | 'deposit' | 'family'>;

export function paymentRequestFor(
  { adapter, decoded, deposit, family }: RequestedPayment,
  amount: bigint | undefined,
  isSuiPayVerified: boolean = SUI_PAY_URI_VERIFIED,
): PaymentRequest {
  const bareAddress: PaymentRequest = { kind: 'address', address: deposit.address };
  if (family === 'sui' && !isSuiPayVerified) return bareAddress;

  const terms = amount === undefined ? decoded.terms : { ...decoded.terms, amount };
  const request = adapter.paymentRequest({ ...decoded, terms }, deposit);
  const namesRegistry = request.kind === 'uri' && /[?&]registry=/i.test(request.uri);
  return request.address === deposit.address && !namesRegistry ? request : bareAddress;
}
