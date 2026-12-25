import {
  ArrowDownIcon,
  ArrowLeftRightIcon,
  CircleCheckIcon,
  CirclePauseIcon,
  CirclePlusIcon,
  ClockCheckIcon,
  ClockIcon,
  ContrastIcon,
  EyeIcon,
  InfoIcon,
  ListIcon,
  SplitIcon,
  type LucideIcon,
} from 'lucide-react';

export const PAYMENT_STATUSES = [
  'waiting',
  'seen',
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

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface StatusLook {
  readonly variant: 'default' | 'info' | 'success' | 'warning';
  readonly Icon: LucideIcon;
}

const LOOKS: Readonly<Record<PaymentStatus, StatusLook>> = {
  waiting: { variant: 'default', Icon: ClockIcon },
  seen: { variant: 'info', Icon: EyeIcon },
  paid: { variant: 'success', Icon: CircleCheckIcon },
  paid_within_tolerance: { variant: 'success', Icon: CircleCheckIcon },
  paid_late: { variant: 'success', Icon: ClockCheckIcon },
  partial: { variant: 'warning', Icon: ContrastIcon },
  overpaid: { variant: 'info', Icon: CirclePlusIcon },
  wrong_asset: { variant: 'warning', Icon: ArrowLeftRightIcon },
  wrong_network: { variant: 'warning', Icon: SplitIcon },
  below_minimum: { variant: 'warning', Icon: ArrowDownIcon },
  held: { variant: 'info', Icon: CirclePauseIcon },
  arrivals: { variant: 'info', Icon: ListIcon },
};

/** The server may send a status that is newer than this page. */
export function isPaymentStatus(status: string): status is PaymentStatus {
  return Object.hasOwn(LOOKS, status);
}

export function statusLook(status: string): StatusLook {
  return isPaymentStatus(status) ? LOOKS[status] : { variant: 'default', Icon: InfoIcon };
}
