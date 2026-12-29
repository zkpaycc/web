import { formatDisplayAmount } from '@zkpay/i18n';
import { computeEip155Fee } from '@zkpay/sdk/evm/sweep';

const USDC_DECIMALS = 6;

interface Split {
  readonly paid: string;
  readonly fee: string;
  readonly received: string;
}

export function formatUsdc(units: bigint): string {
  return formatDisplayAmount(units, USDC_DECIMALS, 'en').display;
}

/** What the contract does with a payment of that many units of USDC. The fee is the same on every network. */
export function splitUsdc(units: bigint): Split {
  const { fee, merchant } = computeEip155Fee(units);
  return { paid: formatUsdc(units), fee: formatUsdc(fee), received: formatUsdc(merchant) };
}
