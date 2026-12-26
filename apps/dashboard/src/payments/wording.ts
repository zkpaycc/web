import type { Payment } from '../api/types.ts';

export interface Words {
  readonly label: string;
  readonly meaning: string;
}

const PAYMENT_STATES = {
  waiting: { label: 'Waiting', meaning: 'Nothing has arrived yet.' },
  seen: {
    label: 'Seen, not final',
    meaning: 'A payment is on its way. Wait until it is final before you ship anything.',
  },
  arrivals: { label: 'Arrivals', meaning: 'This link takes any amount, any number of times.' },
  paid: { label: 'Paid', meaning: 'The full amount arrived and is final.' },
  paid_within_tolerance: {
    label: 'Paid, a little short',
    meaning: 'The customer sent slightly less than you asked for, within the tolerance you set.',
  },
  paid_late: { label: 'Paid late', meaning: 'The full amount arrived after the price had expired.' },
  partial: {
    label: 'Paid in part',
    meaning: 'The customer sent less than you asked for. They can send the rest to the same address.',
  },
  overpaid: { label: 'Overpaid', meaning: 'The customer sent more than you asked for.' },
  below_minimum: {
    label: 'Too small to forward',
    meaning: 'What arrived is below the smallest amount that is forwarded on its own.',
  },
  wrong_asset: {
    label: 'Another token arrived',
    meaning: 'The customer sent a token that you did not ask for.',
  },
  wrong_network: {
    label: 'Arrived on another network',
    meaning: 'The customer sent the money on a network that you did not ask for.',
  },
  held: { label: 'On hold', meaning: 'The money arrived and waits at the payment address.' },
} as const satisfies Readonly<Record<string, Words>>;

const FORWARD_STATES: Readonly<Record<string, string>> = {
  none: 'Nothing yet',
  pending: 'Waiting to forward',
  forwarded: 'Sent to you',
  held: 'Held',
  forward_failed: 'Could not be forwarded',
};

const EXCEPTIONS = {
  partial: {
    label: 'Paid in part',
    meaning: 'Ask the customer for the rest, accept it as paid, or pay it back.',
  },
  below_minimum: {
    label: 'Too small to forward',
    meaning: 'It waits at the payment address until more arrives there or you forward it yourself.',
  },
  overpaid: { label: 'Overpaid', meaning: 'Pay the difference back, or accept it.' },
  late: { label: 'Paid late', meaning: 'The price had expired. Accept it, or pay it back.' },
  wrong_asset: {
    label: 'Another token arrived',
    meaning: 'Accept it, pay it back, or forward it yourself if zkpay does not list the token.',
  },
  wrong_network: {
    label: 'Arrived on another network',
    meaning: "zkpay doesn't send this on. You can, from your own wallet, if you control your address there.",
  },
  held: { label: 'Held', meaning: 'Your address did not take the money. It stays at the payment address.' },
  forward_failed: {
    label: 'Could not be forwarded',
    meaning: 'It stays at the payment address. You can forward it yourself.',
  },
} as const satisfies Readonly<Record<string, Words>>;

const RESOLUTIONS: Readonly<Record<string, string>> = {
  marked_paid: 'You accepted it as paid.',
  refunded: 'You paid it back.',
  ignored: 'You dismissed it.',
};

const KINDS = {
  single: 'One-time',
  reusable: 'Reusable',
  per_customer: 'Per customer',
} as const;

export function isPaymentStatus(name: string): name is keyof typeof PAYMENT_STATES {
  return Object.hasOwn(PAYMENT_STATES, name);
}

export function isException(name: string): name is keyof typeof EXCEPTIONS {
  return Object.hasOwn(EXCEPTIONS, name);
}

export function isKind(name: string): name is keyof typeof KINDS {
  return Object.hasOwn(KINDS, name);
}

/** The API can add a name before this page knows it. It is then shown as it is. */
function asItIs(name: string): string {
  return name.replaceAll('_', ' ');
}

export function wordsForPayment({
  status,
  transfers,
}: Pick<Payment, 'status' | 'transfers'>): Words {
  const words = isPaymentStatus(status)
    ? PAYMENT_STATES[status]
    : { label: asItIs(status), meaning: '' };
  return status === 'arrivals'
    ? { ...words, label: `${words.label} (${String(transfers.length)})` }
    : words;
}

export function wordsForException(name: string): Words {
  return isException(name) ? EXCEPTIONS[name] : { label: asItIs(name), meaning: '' };
}

export function forwardLabel(status: string): string {
  return FORWARD_STATES[status] ?? asItIs(status);
}

export function resolutionLabel(resolution: string): string {
  return RESOLUTIONS[resolution] ?? asItIs(resolution);
}

export function kindLabel(kind: string): string {
  return isKind(kind) ? KINDS[kind] : asItIs(kind);
}

interface Option {
  readonly value: string;
  readonly label: string;
}

function optionsFrom(states: Readonly<Record<string, Words>>): readonly Option[] {
  return Object.entries(states).map(([value, { label }]) => ({ value, label }));
}

export const PAYMENT_STATUS_OPTIONS = optionsFrom(PAYMENT_STATES);

export const EXCEPTION_OPTIONS = optionsFrom(EXCEPTIONS);

export const KIND_OPTIONS: readonly Option[] = Object.entries(KINDS).map(([value, label]) => ({
  value,
  label,
}));
