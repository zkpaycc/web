import type { Asset, Network } from '@zkpay/registry';
import { suggestedAmount } from '@zkpay/ui/lib/suggested-amount';
import { readAmount } from '../payments/amounts.ts';
import type { LinkKind, LinkRequest } from './create-link.ts';

/** `customer:` and the reference together have room for 128 characters. */
export const MOST_CUSTOMER_LETTERS = 119;
export const MOST_REFERENCE_LETTERS = 128;

export interface LinkDraft {
  readonly kind: LinkKind;
  readonly network: Network;
  readonly asset: Asset;
  readonly destination: string;
  /** Missing until someone types into the field, which shows a suggestion before that. */
  readonly amount?: string;
  readonly reference: string;
  readonly customer: string;
}

export function amountIn({ amount, asset }: LinkDraft): string {
  return amount ?? suggestedAmount(asset.symbol);
}

export function readDraft(draft: LinkDraft): LinkRequest {
  const { kind, network, asset, destination } = draft;
  if (kind === 'single') {
    const typed = amountIn(draft).trim();
    if (typed === '') {
      throw new Error('Enter an amount for a one-time payment.');
    }
    const orderRef = draft.reference.trim();
    if (orderRef.length > MOST_REFERENCE_LETTERS) {
      throw new Error(`Enter a reference of at most ${String(MOST_REFERENCE_LETTERS)} characters.`);
    }
    return {
      kind: 'single',
      network: network.caip2,
      asset: asset.id,
      amount: readAmount(typed, asset),
      destination,
      referenceId: orderRef === '' ? undefined : orderRef,
    };
  }
  const customer = draft.customer.trim();
  return {
    kind: 'per_customer',
    network: network.caip2,
    asset: asset.id,
    amount: undefined,
    destination,
    referenceId: customer === '' ? undefined : referenceFor(customer),
  };
}

function referenceFor(customer: string): string {
  if (customer.length > MOST_CUSTOMER_LETTERS) {
    throw new Error(
      `Enter a customer reference of at most ${String(MOST_CUSTOMER_LETTERS)} characters.`,
    );
  }
  return `customer:${customer}`;
}

export function keyOf(request: LinkRequest): string {
  return Object.values(request).map(String).join(' ');
}
