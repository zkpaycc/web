import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { PaymentQr } from '@zkpay/ui/payment/payment-qr';
import { QrCode } from '@zkpay/ui/payment/qr-code';
import { cn } from 'cn';
import { QrCodeIcon, SmartphoneIcon } from 'lucide-react';
import { useState } from 'react';
import { isHosted } from '../buildMode.ts';
import { phoneCheckoutUrlFor } from '../checkout/phone-link.ts';
import { useLanguage } from '../language.tsx';
import { coinName, formatMoney } from '../money.ts';
import { paymentRequestFor, type PaymentTerms, type VerifiedPayment } from '../pipeline.ts';

function CodePlaceholder({ hasPhoneToggle }: { readonly hasPhoneToggle: boolean }) {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      {hasPhoneToggle ? <Skeleton className="hidden h-13.5 w-full max-w-60 rounded-xl md:block" /> : null}
      <Skeleton className="aspect-square w-full max-w-60 rounded-xl" />
      <Skeleton className="h-10 w-full max-w-60 rounded-md" />
    </div>
  );
}

interface RequestCodeProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly amount: bigint | undefined;
}

function defaultQrMode(phoneUrl: string | undefined): 'phone' | 'wallet' {
  if (phoneUrl === undefined || typeof window === 'undefined') return 'wallet';
  return typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 768px)').matches
    ? 'phone'
    : 'wallet';
}

export function RequestCode({ terms, payment, amount }: RequestCodeProps) {
  const { coin, display } = terms;
  const language = useLanguage();
  const ui = useUiStrings();
  const { qr: text } = language.text;

  const phoneUrl =
    typeof window === 'undefined' ? undefined : phoneCheckoutUrlFor(terms.id, window.location, isHosted());
  const [mode, setMode] = useState<'wallet' | 'phone'>(() => defaultQrMode(phoneUrl));

  if (payment === undefined) return <CodePlaceholder hasPhoneToggle={phoneUrl !== undefined} />;

  const request = paymentRequestFor(payment, amount);
  const caption =
    amount === undefined
      ? text.any(coinName(coin, language), display.networkName)
      : text.exactly(formatMoney(amount, coin, language), display.networkName);

  const toggleButtonClass = (active: boolean) =>
    cn(
      'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 text-center text-sm font-medium transition-[color,background-color,border-color,box-shadow] duration-200 ease-out select-none',
      active
        ? 'border-border bg-card text-foreground shadow-xs contrast-more:border-foreground dark:bg-accent forced-colors:border-[Highlight] forced-colors:bg-[Highlight] forced-colors:text-[HighlightText] forced-colors:forced-color-adjust-none'
        : 'border-transparent text-muted-foreground hover:text-foreground',
    );

  return (
    <div className="flex w-full flex-col items-center gap-3">
      {phoneUrl === undefined ? null : (
        <div
          role="group"
          aria-label={text.modeLabel}
          className="hidden w-full max-w-60 grid-cols-2 gap-1 rounded-xl border bg-muted/70 p-1 md:grid dark:bg-background"
        >
          <button
            type="button"
            aria-pressed={mode === 'phone'}
            onClick={() => {
              setMode('phone');
            }}
            className={toggleButtonClass(mode === 'phone')}
          >
            <SmartphoneIcon aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{text.phoneTab}</span>
          </button>
          <button
            type="button"
            aria-pressed={mode === 'wallet'}
            onClick={() => {
              setMode('wallet');
            }}
            className={toggleButtonClass(mode === 'wallet')}
          >
            <QrCodeIcon aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{text.walletTab}</span>
          </button>
        </div>
      )}
      {mode === 'phone' && phoneUrl !== undefined ? (
        <div data-slot="payment-qr" className="flex w-full flex-col items-center gap-3">
          <QrCode payload={phoneUrl} ecc="M" caption={text.phoneCaption} />
          <Disclosure title={ui.qrContents} className="w-full border-t">
            <CopyValue long className="text-xs">{phoneUrl}</CopyValue>
          </Disclosure>
        </div>
      ) : (
        <PaymentQr
          address={request.address}
          requestUri={request.kind === 'uri' ? request.uri : undefined}
          caption={caption}
        />
      )}
    </div>
  );
}
