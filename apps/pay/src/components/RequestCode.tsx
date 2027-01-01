import { Skeleton } from '@zkpay/ui/components/skeleton';
import { PaymentQr, QrWithContents } from '@zkpay/ui/payment/payment-qr';
import { cn } from 'cn';
import { QrCodeIcon, SmartphoneIcon, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { isHosted } from '../buildMode.ts';
import { isPhone, phoneCheckoutUrlFor } from '../checkout/phone-link.ts';
import { useLanguage } from '../language.tsx';
import { coinName, formatMoney } from '../money.ts';
import { paymentRequestFor, type PaymentTerms, type VerifiedPayment } from '../pipeline.ts';

function CodePlaceholder({ hasPhoneToggle }: { readonly hasPhoneToggle: boolean }) {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      {hasPhoneToggle ? <Skeleton className="h-13.5 w-full max-w-60 rounded-xl" /> : null}
      <Skeleton className="aspect-square w-full max-w-60 rounded-xl" />
      <Skeleton className="h-10 w-full max-w-60 rounded-md" />
    </div>
  );
}

interface ModeButtonProps {
  readonly Icon: LucideIcon;
  readonly label: string;
  readonly isPressed: boolean;
  readonly onPress: () => void;
}

function ModeButton({ Icon, label, isPressed, onPress }: ModeButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={isPressed}
      onClick={onPress}
      className={cn(
        'inline-flex min-h-11 grow basis-[calc(50%-0.125rem)] items-center justify-center gap-1.5 rounded-lg border px-2 text-center text-sm font-medium transition-[color,background-color,border-color,box-shadow] duration-200 ease-out select-none',
        isPressed
          ? 'border-border bg-card text-foreground shadow-xs contrast-more:border-foreground dark:bg-accent forced-colors:border-[Highlight] forced-colors:bg-[Highlight] forced-colors:text-[HighlightText] forced-colors:forced-color-adjust-none'
          : 'border-transparent text-muted-foreground hover:text-foreground',
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </button>
  );
}

interface RequestCodeProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly amount: bigint | undefined;
  readonly showsContents?: boolean | undefined;
}

export function RequestCode({ terms, payment, amount, showsContents }: RequestCodeProps) {
  const { coin, display } = terms;
  const language = useLanguage();
  const { qr: text } = language.text;

  const phoneUrl = isPhone() ? undefined : phoneCheckoutUrlFor(terms.id, window.location, isHosted());
  const [mode, setMode] = useState<'wallet' | 'phone'>(() => (phoneUrl === undefined ? 'wallet' : 'phone'));

  if (payment === undefined) return <CodePlaceholder hasPhoneToggle={phoneUrl !== undefined} />;

  const request = paymentRequestFor(payment, amount);
  const caption =
    amount === undefined
      ? text.any(coinName(coin, language), display.networkName)
      : text.exactly(formatMoney(amount, coin, language), display.networkName);

  return (
    <div className="flex w-full flex-col items-center gap-3">
      {phoneUrl === undefined ? null : (
        <div
          role="group"
          aria-label={text.modeLabel}
          className="flex w-full max-w-60 flex-wrap gap-1 rounded-xl border bg-muted/70 p-1 dark:bg-background"
        >
          <ModeButton
            Icon={SmartphoneIcon}
            label={text.phoneTab}
            isPressed={mode === 'phone'}
            onPress={() => {
              setMode('phone');
            }}
          />
          <ModeButton
            Icon={QrCodeIcon}
            label={text.walletTab}
            isPressed={mode === 'wallet'}
            onPress={() => {
              setMode('wallet');
            }}
          />
        </div>
      )}
      {mode === 'phone' && phoneUrl !== undefined ? (
        <QrWithContents payload={phoneUrl} ecc="M" caption={text.phoneCaption} showsContents={showsContents} />
      ) : (
        <PaymentQr
          address={request.address}
          requestUri={request.kind === 'uri' ? request.uri : undefined}
          caption={caption}
          showsContents={showsContents}
        />
      )}
    </div>
  );
}
