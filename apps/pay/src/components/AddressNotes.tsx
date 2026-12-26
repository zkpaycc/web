import type { DecodedId } from '@zkpay/core';
import { useLanguage, useText } from '../language.tsx';
import { coinName } from '../money.ts';
import type { PaymentTerms } from '../pipeline.ts';
import { formatSol, type SolanaCosts } from '../solana-costs.ts';
import { Note } from './Note.tsx';

const ADDRESS_LENGTHS: Readonly<Record<string, number>> = { eip155: 42, solana: 44, sui: 66 };

export function addressLength({ familyName = '' }: DecodedId): number {
  return ADDRESS_LENGTHS[familyName] ?? 42;
}

function CostNote({ costs, coin }: { readonly costs: SolanaCosts; readonly coin: PaymentTerms['coin'] }) {
  const language = useLanguage();
  const { address: text } = language.text;
  const { minimum, isRecipientEmpty, tokenAccountRent } = costs;
  if (tokenAccountRent !== undefined) {
    return <Note>{text.tokenAccount(formatSol(tokenAccountRent, 5, language), coinName(coin, language))}</Note>;
  }
  if (minimum === undefined) return null;
  const describeMinimum = isRecipientEmpty === true ? text.recipientMinimum : text.accountMinimum;
  return <Note>{describeMinimum(formatSol(minimum, 7, language))}</Note>;
}

interface AddressNotesProps {
  readonly terms: PaymentTerms;
  readonly costs: SolanaCosts;
}

export function AddressNotes({ terms: { coin, decoded }, costs }: AddressNotesProps) {
  const { address: text } = useText();
  return (
    <>
      <CostNote costs={costs} coin={coin} />
      {decoded.familyName === 'eip155' && coin.isNative ? <Note>{text.lowGas}</Note> : null}
    </>
  );
}
