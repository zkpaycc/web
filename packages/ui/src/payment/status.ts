import type { IconName } from '../base/Icon.tsx';

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export const KNOWN_STATUSES = [
  'waiting',
  'seen',
  'confirming',
  'paid',
  'paid_within_tolerance',
  'paid_late',
  'partial',
  'overpaid',
  'wrong_asset',
  'wrong_network',
  'below_minimum',
  'held',
  'arrivals',
] as const;

export type KnownPaymentStatus = (typeof KNOWN_STATUSES)[number];

const STATUS_MAP: Readonly<Record<KnownPaymentStatus, { readonly tone: Tone; readonly icon: IconName }>> = {
  waiting: { tone: 'neutral', icon: 'clock' },
  seen: { tone: 'info', icon: 'eye' },
  confirming: { tone: 'info', icon: 'progress' },
  paid: { tone: 'success', icon: 'check' },
  paid_within_tolerance: { tone: 'success', icon: 'check' },
  paid_late: { tone: 'success', icon: 'check-clock' },
  partial: { tone: 'warning', icon: 'half-circle' },
  overpaid: { tone: 'info', icon: 'plus' },
  wrong_asset: { tone: 'warning', icon: 'swap' },
  wrong_network: { tone: 'warning', icon: 'branch' },
  below_minimum: { tone: 'warning', icon: 'arrow-down' },
  held: { tone: 'info', icon: 'pause' },
  arrivals: { tone: 'info', icon: 'list' },
};

/**
 * Open-enum status mapping (`D-98`, `D-99`, `DS-04`):
 * any unseen future server status safely maps to `{ tone: 'neutral', icon: 'info', known: false }`.
 */
export function stateTone(status: string): {
  readonly tone: Tone;
  readonly icon: IconName;
  readonly known: boolean;
} {
  if (Object.hasOwn(STATUS_MAP, status)) {
    const entry = STATUS_MAP[status as KnownPaymentStatus];
    return { tone: entry.tone, icon: entry.icon, known: true };
  }
  return { tone: 'neutral', icon: 'info', known: false };
}
