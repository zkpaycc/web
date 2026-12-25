import type { Asset, Network } from '@zkpay/registry';
import { suggestedAmount } from '@zkpay/ui';
import { readAmount } from '../payments/amounts.ts';
import type { LinkKind, LinkRequest } from './create-link.ts';

/** `customer:` and the reference together have room for 128 characters. */
export const MOST_CUSTOMER_LETTERS = 119;

/** What stands in the form, as it was typed. */
export interface LinkDraft {
  readonly kind: LinkKind;
  readonly network: Network;
  readonly asset: Asset;
  /** The address that gets the money, as the owner signed it. */
  readonly destination: string;
  /** Missing until someone types into the field, which shows a suggestion before that. */
  readonly amount?: string;
  readonly customer: string;
}

export function amountIn({ amount, asset }: LinkDraft): string {
  return amount ?? suggestedAmount(asset.symbol);
}

/** The payment that the form asks for. Throws with words for the person who filled it in. */
export function readDraft(draft: LinkDraft): LinkRequest {
  const { kind, network, asset, destination } = draft;
  const typed = kind === 'single' ? amountIn(draft).trim() : '';
  return {
    kind: kind === 'single' && typed === '' ? 'reusable' : kind,
    network: network.caip2,
    asset: asset.id,
    amount: typed === '' ? undefined : readAmount(typed, asset),
    destination,
    referenceId: kind === 'per_customer' ? referenceFor(draft.customer.trim()) : undefined,
  };
}

function referenceFor(customer: string): string {
  if (customer === '' || customer.length > MOST_CUSTOMER_LETTERS) {
    throw new Error(
      `Enter a customer reference of 1 to ${String(MOST_CUSTOMER_LETTERS)} characters.`,
    );
  }
  return `customer:${customer}`;
}

/** Two equal requests are one payment. Any other field makes it a new one. */
export function keyOf(request: LinkRequest): string {
  return Object.values(request).map(String).join(' ');
}
