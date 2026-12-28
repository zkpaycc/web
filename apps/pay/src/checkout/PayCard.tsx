import { TextField } from '@zkpay/ui/components/text-field';
import { useState, type ReactNode, type Ref } from 'react';
import { AmountToPay } from '../components/AmountToPay.tsx';
import { SplitCard } from '../components/SplitCard.tsx';
import { UncheckedAddress } from '../components/UncheckedAddress.tsx';
import { useLanguage } from '../language.tsx';
import { coinName, isUnlisted } from '../money.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import { useSolanaCosts, usualSolanaCosts } from '../solana-costs.ts';
import { readTypedAmount } from '../typed-amount.ts';
import type { BrowserWallet } from '../wallets/browser-wallets.ts';
import { PaymentAddress } from './PaymentAddress.tsx';
import { PaymentCode } from './PaymentCode.tsx';
import { WalletPay, type SentTransfer } from './WalletPay.tsx';

interface PayCardProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly gate: ReactNode;
  readonly addressRef: Ref<HTMLDivElement>;
  readonly wallets: readonly BrowserWallet[];
  readonly onSent: (transfer: SentTransfer) => void;
  readonly due: bigint | undefined;
  readonly isRemainder: boolean;
  readonly isReusable: boolean;
  readonly isPageHeading: boolean;
  readonly footer: ReactNode;
}

export function PayCard({
  terms,
  payment,
  gate,
  addressRef,
  wallets,
  onSent,
  due,
  isRemainder,
  isReusable,
  isPageHeading,
  footer,
}: PayCardProps) {
  const language = useLanguage();
  const { text } = language;
  const { coin } = terms;
  const costs = useSolanaCosts(payment) ?? usualSolanaCosts(terms);
  const [typed, setTyped] = useState('');
  const isAmountUnknowable = due === undefined && isUnlisted(coin);
  const typedAmount = readTypedAmount(typed, coin, costs, language);
  const amount = due ?? typedAmount.amount;
  const isTooSmallForManual =
    !isRemainder && due !== undefined && costs.minimum !== undefined && due < costs.minimum;
  const isTooSmallForWallet = isTooSmallForManual && costs.isRecipientEmpty === true;
  const hasWallet = wallets.length > 0 && !isAmountUnknowable;

  const whatToSend = (
    <div className="flex flex-col gap-5">
      <AmountToPay terms={terms} due={due} isRemainder={isRemainder} isPageHeading={isPageHeading} />
      {due !== undefined || isAmountUnknowable ? null : (
        <TextField
          kind="amount"
          label={text.amount.typed}
          hint={text.amount.typedHint}
          error={typedAmount.problem}
          suffix={coinName(coin, language)}
          value={typed}
          onValueChange={setTyped}
          className="max-w-sm"
        />
      )}
    </div>
  );

  if (gate !== undefined) {
    return (
      <SplitCard>
        {whatToSend}
        {gate}
      </SplitCard>
    );
  }
  return (
    <SplitCard side={<PaymentCode terms={terms} payment={payment} amount={amount} />} footer={footer}>
      {whatToSend}
      {hasWallet ? (
        <WalletPay
          terms={terms}
          wallets={wallets}
          payment={payment}
          amount={amount}
          obstacle={isTooSmallForWallet ? text.address.belowMinimum : undefined}
          onSent={onSent}
        />
      ) : null}
      <div className="flex flex-col gap-4">
        {payment === undefined ? null : <UncheckedAddress payment={payment} />}
        <PaymentAddress
          ref={addressRef}
          terms={terms}
          payment={payment}
          due={due}
          isReusable={isReusable}
          isMainWay={!hasWallet}
          costs={costs}
        />
      </div>
    </SplitCard>
  );
}
