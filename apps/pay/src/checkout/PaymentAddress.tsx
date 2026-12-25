import { Disclosure } from '@zkpay/ui/components/disclosure';
import { AddressBlock, AddressPlaceholder } from '@zkpay/ui/payment/address-block';
import type { Ref } from 'react';
import { AddressNotes, Note, addressLength } from '../components/AddressNotes.tsx';
import { useLanguage } from '../language.tsx';
import { formatMoney } from '../money.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import type { SolanaCosts } from '../solana-costs.ts';

interface PaymentAddressProps {
  readonly ref: Ref<HTMLDivElement>;
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly due: bigint | undefined;
  readonly isReusable: boolean;
  readonly isMainWay: boolean;
  readonly costs: SolanaCosts;
}

export function PaymentAddress({ ref, terms, payment, due, isReusable, isMainWay, costs }: PaymentAddressProps) {
  const language = useLanguage();
  const { address: text } = language.text;
  const { coin, decoded, display, caseSensitive } = terms;
  const { networkName } = display;

  if (payment === undefined) {
    return <AddressPlaceholder network={networkName} characters={addressLength(decoded)} />;
  }

  return (
    <AddressBlock
      ref={ref}
      data-pay-control="true"
      address={payment.deposit.address}
      network={networkName}
      caseSensitive={caseSensitive}
      copyVariant={isMainWay ? 'default' : 'outline'}
    >
      {payment.crossCheck.kind === 'computed_here' ? <Note>{text.computedHere}</Note> : null}
      {isReusable ? <Note>{text.reusable}</Note> : null}
      <AddressNotes terms={terms} costs={costs} />
      <div className="mt-1 divide-y border-t">
        <Disclosure title={text.walletWarning}>
          {isReusable ? null : <p>{text.firstSend}</p>}
          <p>{text.lookalike}</p>
        </Disclosure>
        <Disclosure title={text.fromExchange}>
          <ul className="list-disc space-y-1 ps-5">
            <li>{text.exchangeNetwork(networkName)}</li>
            {due === undefined ? null : <li>{text.exchangeAmount(formatMoney(due, coin, language))}</li>}
            <li>{text.exchangeMemo}</li>
            <li>{text.exchangeMinimum}</li>
          </ul>
        </Disclosure>
      </div>
    </AddressBlock>
  );
}
