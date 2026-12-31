import { formatDisplayAmount, parseExactDecimal } from '@zkpay/i18n';
import type { Asset, Snapshot } from '@zkpay/registry';
import { shortAddress } from '../accounts.ts';
import { findAsset } from './registry.ts';

const MIN_DECIMALS_SHOWN = 2;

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

export function readAmount(typed: string, { decimals }: Asset): bigint {
  return parseExactDecimal(typed.trim(), decimals);
}
