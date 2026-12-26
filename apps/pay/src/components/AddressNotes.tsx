import type { DecodedId } from '@zkpay/core';
import { useLanguage, useText } from '../language.tsx';
import { coinName, nativeCoinOf } from '../money.ts';
import type { PaymentTerms } from '../pipeline.ts';
import { formatCost, type SolanaCosts } from '../solana-costs.ts';
import { Note } from './Note.tsx';

const ADDRESS_LENGTHS: Readonly<Record<string, number>> = { eip155: 42, solana: 44, sui: 66 };

export function addressLength({ familyName = '' }: DecodedId): number {
  return ADDRESS_LENGTHS[familyName] ?? 42;
}

interface AddressNotesProps {
  readonly terms: PaymentTerms;
  readonly costs: SolanaCosts;
}

function CostNote({ terms: { coin, display }, costs }: AddressNotesProps) {
  const language = useLanguage();
  const { address: text } = language.text;
  const { minimum, isRecipientEmpty, tokenAccountRent } = costs;
  const networkCoin = nativeCoinOf(display.caip2);
  if (tokenAccountRent !== undefined) {
    return <Note>{text.tokenAccount(formatCost(tokenAccountRent, networkCoin, 5, language), coinName(coin, language))}</Note>;
  }
  if (minimum === undefined) return null;
  const describeMinimum = isRecipientEmpty === true ? text.recipientMinimum : text.accountMinimum;
  return <Note>{describeMinimum(formatCost(minimum, networkCoin, 7, language))}</Note>;
}

export function AddressNotes({ terms, costs }: AddressNotesProps) {
  const { address: text } = useText();
  const { coin, decoded } = terms;
  return (
    <>
      <CostNote terms={terms} costs={costs} />
      {decoded.familyName === 'eip155' && coin.isNative ? <Note>{text.lowGas}</Note> : null}
    </>
  );
}
