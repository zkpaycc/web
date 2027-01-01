import { isDetectedInFull, isPaid, type Payment } from '@zkpay/sdk';

export function isFastReturn(live: Payment): boolean {
  return live.return_on === 'detected' && isDetectedInFull(live) && !isPaid(live);
}
