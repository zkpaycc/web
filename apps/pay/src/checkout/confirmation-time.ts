import type { Messages } from '@zkpay/i18n';
import type { Network } from '@zkpay/registry';

type ConfirmationTime = keyof Messages['pay']['confirmationTimes'];

export function confirmationTimeOn({
  finality,
  name,
}: Pick<Network, 'finality' | 'name'>): ConfirmationTime | undefined {
  if (finality.kind === 'commitment' || finality.kind === 'checkpoint') return 'seconds';
  if (finality.kind === 'tag' && finality.value === 'safe') return 'minuteOrTwo';
  return name === 'Ethereum' ? 'upToTwentyMinutes' : undefined;
}

export function formatStopwatch(seconds: number): string {
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}
