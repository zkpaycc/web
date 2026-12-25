import type { Snapshot } from '@zkpay/registry';
import { isFamily, readAddress } from '../families.ts';
import { amountToType, describeAmount, readAmount } from '../payments/amounts.ts';
import { findAsset } from '../payments/registry.ts';
import type { Refund } from './refund-record.ts';
import type { RefundableTransfer } from './refundable.ts';

/** What stands in the form, as it was typed. */
export interface RefundDraft {
  readonly to: string;
  readonly amount: string;
  readonly isAddressChecked: boolean;
}

export function draftFor(
  { from = '', suggested, asset }: RefundableTransfer,
  registry: Snapshot,
): RefundDraft {
  return {
    to: from,
    amount: amountToType(suggested, findAsset(registry, asset)),
    isAddressChecked: false,
  };
}

/** The refund that the form asks for. Throws with words for the person who filled it in. */
export function readDraft(
  { to, amount: typedAmount }: RefundDraft,
  { network, asset, limit }: RefundableTransfer,
  registry: Snapshot,
): Refund {
  const [family = ''] = network.split(':');
  if (!isFamily(family)) throw new Error("This page doesn't know this network.");
  const amount = readAmount(typedAmount, findAsset(registry, asset));
  if (amount > limit) {
    const most = describeAmount(registry, asset, limit);
    throw new Error(`This transfer brought ${most}. A refund can't be more.`);
  }
  return { network, asset, amount: String(amount), to: readAddress(family, to) };
}
