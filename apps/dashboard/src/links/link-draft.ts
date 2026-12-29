import type { Asset, Network } from '@zkpay/registry';
import { suggestedAmount } from '@zkpay/ui/lib/suggested-amount';
import { readAmount } from '../payments/amounts.ts';
import type { LinkKind, LinkRequest, ReturnOnOption } from './create-link.ts';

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
  readonly redirectUrl?: string;
  readonly cancelUrl?: string;
  readonly quoteExpiryMinutes?: number;
  readonly returnOn?: ReturnOnOption | 'default';
}

export function amountIn({ amount, asset }: LinkDraft): string {
  return amount ?? suggestedAmount(asset.symbol);
}

function parseOptionalLink(raw: string | undefined, label: string, testnet: boolean): string | undefined {
  const clean = (raw ?? '').trim();
  if (clean === '') return undefined;
  if (!URL.canParse(clean)) throw new Error(`Enter a valid URL for ${label}.`);
  const parsed = new URL(clean);
  const allowLocal =
    (testnet || import.meta.env.DEV) &&
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !allowLocal) {
    throw new Error(`${label} must start with https://.`);
  }
  return clean;
}

export function readDraft(draft: LinkDraft): LinkRequest {
  const { kind, network, asset, destination } = draft;
  const redirectUrl = parseOptionalLink(draft.redirectUrl, 'Return URL', network.testnet);
  const cancelUrl = parseOptionalLink(draft.cancelUrl, 'Cancel URL', network.testnet);
  if (kind === 'single') {
    const typed = amountIn(draft).trim();
    if (typed === '') {
      throw new Error('Enter an amount for a one-time payment.');
    }
    const orderRef = draft.reference.trim();
    if (orderRef.length > MOST_REFERENCE_LETTERS) {
      throw new Error(`Enter a reference of at most ${String(MOST_REFERENCE_LETTERS)} characters.`);
    }
    const quoteExpiry =
      draft.quoteExpiryMinutes !== undefined && draft.quoteExpiryMinutes > 0
        ? Math.floor(Date.now() / 1000) + draft.quoteExpiryMinutes * 60
        : undefined;
    const returnOn =
      draft.returnOn !== undefined && draft.returnOn !== 'default' ? draft.returnOn : undefined;
    return {
      kind: 'single',
      network: network.caip2,
      asset: asset.id,
      amount: readAmount(typed, asset),
      destination,
      referenceId: orderRef === '' ? undefined : orderRef,
      redirectUrl,
      cancelUrl,
      quoteExpiry,
      returnOn,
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
    redirectUrl,
    cancelUrl,
    quoteExpiry: undefined,
    returnOn: undefined,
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
  return [
    request.kind,
    request.network,
    request.asset,
    request.amount?.toString() ?? '',
    request.destination,
    request.referenceId ?? '',
    request.redirectUrl ?? '',
    request.cancelUrl ?? '',
    request.returnOn ?? '',
  ].join('|');
}
