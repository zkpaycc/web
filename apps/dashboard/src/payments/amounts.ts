import { formatDisplayAmount, formatExactDecimal, parseExactDecimal } from '@zkpay/i18n';
import type { Asset, Snapshot } from '@zkpay/registry';
import { shortAddress } from '../accounts.ts';
import { findAsset } from './registry.ts';

const MIN_DECIMALS_SHOWN = 2;

/** An amount in words. A token that zkpay doesn't list has no known decimals, so it stays in its smallest unit. */
export function describeAmount(registry: Snapshot, assetId: string, amount: bigint): string {
  const asset = findAsset(registry, assetId);
  if (asset === undefined) {
    return `${String(amount)} smallest units of unknown token ${shortAddress(tokenIn(assetId))}`;
  }
  const { display } = formatDisplayAmount(amount, asset.decimals, 'en', MIN_DECIMALS_SHOWN);
  return `${display} ${asset.symbol}`;
}

function tokenIn(assetId: string): string {
  return assetId.slice(assetId.lastIndexOf(':') + 1);
}

/** The amount as a person types it into a field. */
export function amountToType(amount: bigint, asset: Asset | undefined): string {
  return asset === undefined
    ? String(amount)
    : formatExactDecimal(amount, asset.decimals, Math.min(MIN_DECIMALS_SHOWN, asset.decimals));
}

/** The typed amount in the smallest unit. Throws with words for the person who typed it. */
export function readAmount(typed: string, asset: Asset | undefined): bigint {
  return parseExactDecimal(typed.trim(), asset?.decimals ?? 0);
}
