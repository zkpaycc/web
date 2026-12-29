import type { Messages } from '@zkpay/i18n';
import type { Network } from '@zkpay/registry';

type ConfirmationTime = keyof Messages['pay']['confirmationTimes'];

export function confirmationTimeOn({ finality }: Pick<Network, 'finality'>): ConfirmationTime | undefined {
  const seconds = finality.estimatedSeconds;
  if (typeof seconds !== 'number') return undefined;
  if (seconds <= 30) return 'seconds';
  if (seconds <= 180) return 'minuteOrTwo';
  return 'upToTwentyMinutes';
}

export function formatStopwatch(seconds: number): string {
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}
