import type { Payment } from '@zkpay/sdk';
import { isPaymentStatus, type PaymentStatus } from '@zkpay/ui/lib/payment-status';

/** Folded away, the address is one click from view, so that nobody pays twice by accident. */
export type PayControls = 'open' | 'folded' | 'none';

export interface PaymentProgress {
  readonly status: string;
  /** Only zkpay can say that a payment is paid. */
  readonly source: 'zkpay' | 'network';
  readonly received: bigint;
  readonly missing: bigint;
  /** What a wallet or QR code asks for. Undefined when the payment takes any amount. */
  readonly due: bigint | undefined;
  readonly controls: PayControls;
}

export interface Evidence {
  readonly asked: bigint | undefined;
  readonly payment: Payment | null;
  /** The most that this visit has seen at the address, because a forward empties it again. */
  readonly highestBalance: bigint;
}

const CONTROLS: Readonly<Record<PaymentStatus, PayControls>> = {
  waiting: 'open',
  seen: 'folded',
  paid: 'none',
  paid_within_tolerance: 'none',
  paid_late: 'none',
  partial: 'open',
  overpaid: 'none',
  wrong_asset: 'folded',
  wrong_network: 'none',
  below_minimum: 'open',
  held: 'none',
  arrivals: 'open',
};

/** What decides between these is whether the amount is complete once everything on its way has arrived. */
const ON_THE_WAY: readonly string[] = ['seen', 'partial', 'below_minimum'] satisfies PaymentStatus[];

export function isForwarded({ settlement_status }: Payment): boolean {
  return settlement_status === 'forwarded';
}

function statusFromBalance(asked: bigint | undefined, balance: bigint): PaymentStatus {
  if (balance === 0n) return 'waiting';
  if (asked === undefined) return 'arrivals';
  return balance >= asked ? 'seen' : 'partial';
}

function statusForPayer(reported: string, isOnePayment: boolean, missing: bigint, received: bigint): string {
  if (!ON_THE_WAY.includes(reported)) return reported;
  if (!isOnePayment) return 'arrivals';
  if (missing === 0n) return 'seen';
  return reported === 'seen' && received > 0n ? 'partial' : reported;
}

function missingFrom(asked: bigint, received: bigint, toleranceBps: number): bigint {
  const accepted = asked - (asked * BigInt(toleranceBps)) / 10_000n;
  return received >= accepted ? 0n : asked - received;
}

export function progressOf({ asked, payment, highestBalance }: Evidence): PaymentProgress {
  const received =
    payment === null ? highestBalance : BigInt(payment.received.confirmed) + BigInt(payment.received.pending);
  const isOnePayment = asked !== undefined && (payment === null || payment.kind === 'single');
  const missing = isOnePayment ? missingFrom(asked, received, payment?.tolerance_bps ?? 0) : 0n;
  const reported = payment === null ? statusFromBalance(asked, highestBalance) : payment.status;
  const status = statusForPayer(reported, isOnePayment, missing, received);
  const controlsOfOnePayment = isPaymentStatus(status) ? CONTROLS[status] : 'folded';

  return {
    status,
    source: payment === null ? 'network' : 'zkpay',
    received,
    missing,
    due: missing > 0n ? missing : asked,
    controls: isOnePayment ? controlsOfOnePayment : 'open',
  };
}
