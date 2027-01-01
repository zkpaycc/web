import { Button } from '@zkpay/ui/components/button';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { TextField } from '@zkpay/ui/components/text-field';
import { cn } from 'cn';
import { walletLinks, type WalletBrowseEntry } from '@zkpay/wallets';
import { AlertTriangleIcon } from 'lucide-react';
import { useCallback, useState, type ReactNode, type Ref } from 'react';
import { AmountToPay } from '../components/AmountToPay.tsx';
import { SpokenNote } from '../components/SpokenNote.tsx';
import { SplitCard } from '../components/SplitCard.tsx';
import { UncheckedAddress } from '../components/UncheckedAddress.tsx';
import { useLanguage } from '../language.tsx';
import { coinName, formatMoney, isUnlisted } from '../money.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import { useSolanaCosts, usualSolanaCosts } from '../solana-costs.ts';
import { readTypedAmount } from '../typed-amount.ts';
import {
  rememberBrowseWallet,
  useRecentBrowseWallet,
  type BrowserWallet,
} from '../wallets/browser-wallets.ts';
import { MobileWalletLinks, MobileWalletLinksPlaceholder } from '../wallets/MobileWalletLinks.tsx';
import { isMobileBrowser } from './phone-link.ts';
import { PaymentAddress } from './PaymentAddress.tsx';
import { PaymentCode } from './PaymentCode.tsx';
import { WalletPay, type SentTransfer } from './WalletPay.tsx';

interface PayCardProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly gate: ReactNode;
  readonly addressRef: Ref<HTMLDivElement>;
  readonly wallets: readonly BrowserWallet[];
  readonly isContractBusy: boolean;
  readonly onSent: (transfer: SentTransfer) => void;
  readonly due: bigint | undefined;
  readonly isRemainder: boolean;
  readonly isChannel: boolean;
  readonly isPageHeading: boolean;
  readonly header?: ReactNode;
  readonly footer: ReactNode;
  readonly browseLinkEntries?: readonly WalletBrowseEntry[] | undefined;
}

const STABLECOIN_QUICK_AMOUNTS = ['10', '50', '100'] as const;

export function PayCard({
  terms,
  payment,
  gate,
  addressRef,
  wallets,
  isContractBusy,
  onSent,
  due,
  isRemainder,
  isChannel,
  isPageHeading,
  header,
  footer,
  browseLinkEntries,
}: PayCardProps) {
  const language = useLanguage();
  const { text } = language;
  const { coin, display } = terms;
  const costs = useSolanaCosts(payment) ?? usualSolanaCosts(terms);
  const [typed, setTyped] = useState('');
  const [showAmountInput, setShowAmountInput] = useState(false);
  const [balanceWarnings, setBalanceWarnings] = useState<readonly string[]>([]);
  const handleBalanceWarnings = useCallback((warnings: readonly string[]) => {
    setBalanceWarnings(warnings);
  }, []);
  const isAmountUnknowable = due === undefined && isUnlisted(coin);
  const typedAmount = readTypedAmount(typed, coin, costs, language);
  const amount = due ?? typedAmount.amount;
  const isTooSmallForManual =
    !isRemainder && due !== undefined && costs.minimum !== undefined && due < costs.minimum;
  const isTooSmallForWallet = isTooSmallForManual && costs.isRecipientEmpty === true;
  const hasWallet = wallets.length > 0 && !isAmountUnknowable;
  const browseFamily = terms.decoded.familyName;
  const preferredBrowseId = useRecentBrowseWallet(browseFamily);
  const candidateBrowseLinks =
    !hasWallet &&
    !isAmountUnknowable &&
    browseFamily !== undefined &&
    isMobileBrowser() &&
    typeof window !== 'undefined'
      ? walletLinks({
          family: browseFamily,
          caip2: display.caip2,
          preferredId: preferredBrowseId,
          pageUrl: window.location.href,
          pageOrigin: window.location.origin,
          ...(browseLinkEntries === undefined ? {} : { entries: browseLinkEntries }),
        })
      : [];
  const browseLinks = payment !== undefined ? candidateBrowseLinks : [];
  const hasWalletRail = hasWallet || candidateBrowseLinks.length > 0;
  const collapseAmount = isChannel && due === undefined && !hasWallet && !showAmountInput;
  const isUsdStablecoin = coin.symbol === 'USDC' || coin.symbol === 'USDT';
  const quickAmounts = isChannel && isUsdStablecoin ? STABLECOIN_QUICK_AMOUNTS : undefined;

  const whatToSend = (
    <div className="flex flex-col gap-5">
      <AmountToPay terms={terms} due={due} isRemainder={isRemainder} isPageHeading={isPageHeading} />
      {due !== undefined || isAmountUnknowable ? null : collapseAmount ? (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setShowAmountInput(true);
            }}
          >
            {text.channel.setAmount}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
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
          {isChannel && !hasWallet ? (
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowAmountInput(false);
                  setTyped('');
                }}
              >
                {text.channel.hideAmount}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );

  const disclosures = (
    <div className="divide-y border-t">
      <Disclosure title={text.address.walletWarning}>
        <p>{text.address.lookalike}</p>
      </Disclosure>
      <Disclosure title={text.address.fromExchange}>
        <ul className="list-disc space-y-1 ps-5">
          <li>{text.address.exchangeNetwork(display.networkName)}</li>
          {due === undefined ? null : <li>{text.address.exchangeAmount(formatMoney(due, coin, language))}</li>}
          <li>{text.address.exchangeMemo}</li>
          <li>{text.address.exchangeMinimum}</li>
        </ul>
      </Disclosure>
    </div>
  );

  const addressSection = (
    <div className={cn('flex flex-col gap-4', hasWalletRail && !isChannel && 'border-t pt-5')}>
      {payment === undefined ? null : <UncheckedAddress payment={payment} />}
      <PaymentAddress
        ref={addressRef}
        terms={terms}
        payment={payment}
        due={due}
        isChannel={isChannel}
        isMainWay={isChannel || !hasWalletRail}
        costs={costs}
      />
      {isChannel ? <div className="md:hidden">{disclosures}</div> : null}
    </div>
  );

  const walletSection = hasWallet ? (
    <WalletPay
      terms={terms}
      wallets={wallets}
      payment={payment}
      amount={amount}
      obstacle={isTooSmallForWallet ? text.address.belowMinimum : undefined}
      isContractBusy={isContractBusy}
      onSent={onSent}
      quickAmounts={quickAmounts}
      onPickQuickAmount={setTyped}
      onBalanceWarnings={handleBalanceWarnings}
    />
  ) : browseLinks.length > 0 ? (
    <MobileWalletLinks
      links={browseLinks}
      onSelect={(link) => {
        if (browseFamily === undefined) return;
        rememberBrowseWallet(browseFamily, link.id);
      }}
    />
  ) : payment === undefined && candidateBrowseLinks.length > 0 ? (
    <MobileWalletLinksPlaceholder count={candidateBrowseLinks.length} />
  ) : null;

  if (gate !== undefined) {
    return (
      <SplitCard header={header}>
        {whatToSend}
        {gate}
      </SplitCard>
    );
  }
  return (
    <SplitCard
      header={header}
      side={
        <div className="flex flex-col gap-4">
          <PaymentCode terms={terms} payment={payment} amount={amount} />
          {isChannel ? <div className="hidden md:block">{disclosures}</div> : null}
        </div>
      }
      footer={
        balanceWarnings.length > 0 || footer !== null ? (
          <div className="flex flex-col gap-3">
            {balanceWarnings.length > 0 ? (
              <SpokenNote variant="warning" Icon={AlertTriangleIcon} lines={balanceWarnings} />
            ) : null}
            {footer}
          </div>
        ) : null
      }
    >
      {whatToSend}
      {isChannel ? (
        <>
          {addressSection}
          {walletSection}
        </>
      ) : (
        <>
          {walletSection}
          {addressSection}
        </>
      )}
    </SplitCard>
  );
}
