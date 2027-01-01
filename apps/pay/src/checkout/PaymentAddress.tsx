import { Disclosure } from '@zkpay/ui/components/disclosure';
import { AddressBlock, AddressPlaceholder } from '@zkpay/ui/payment/address-block';
import type { Ref } from 'react';
import { AddressNotes, addressLength } from '../components/AddressNotes.tsx';
import { Note } from '../components/Note.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useLanguage } from '../language.tsx';
import { formatMoney } from '../money.ts';
import { isComputedHere, type PaymentTerms, type VerifiedPayment } from '../pipeline.ts';
import type { SolanaCosts } from '../solana-costs.ts';

interface PaymentAddressProps {
  readonly ref: Ref<HTMLDivElement>;
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly due: bigint | undefined;
  readonly isChannel: boolean;
  readonly isCopyInTitle: boolean;
  readonly isCopyMainAction: boolean;
  readonly costs: SolanaCosts;
}

export function PaymentAddress({
  ref,
  terms,
  payment,
  due,
  isChannel,
  isCopyInTitle,
  isCopyMainAction,
  costs,
}: PaymentAddressProps) {
  const language = useLanguage();
  const { address: text } = language.text;
  const { apiBaseUrl } = usePayEnvironment();
  const { coin, decoded, display, caseSensitive } = terms;
  const { networkName } = display;

  return (
    <div className="flex flex-col gap-2">
      {payment === undefined ? (
        <AddressPlaceholder
          network={networkName}
          characters={addressLength(decoded)}
          isCopyInTitle={isCopyInTitle}
        />
      ) : (
        <AddressBlock
          ref={ref}
          data-pay-control="true"
          address={payment.deposit.address}
          network={networkName}
          caseSensitive={caseSensitive}
          copyVariant={isCopyMainAction ? 'default' : 'outline'}
          isCopyInTitle={isCopyInTitle}
        />
      )}
      {isComputedHere(terms, payment, apiBaseUrl) ? <Note>{text.computedHere}</Note> : null}
      {isChannel ? <Note>{text.channelNote}</Note> : null}
      <AddressNotes terms={terms} costs={costs} />
      <Disclosure title={text.fromExchange} className="border-t">
        <ul className="list-disc space-y-1 ps-5">
          <li>{text.exchangeNetwork(networkName)}</li>
          {due === undefined ? null : <li>{text.exchangeAmount(formatMoney(due, coin, language))}</li>}
          <li>{text.exchangeMemo}</li>
          <li>{text.exchangeMinimum}</li>
        </ul>
      </Disclosure>
    </div>
  );
}
