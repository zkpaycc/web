import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { ExternalLink, TEXT_LINK_CLASSES } from '@zkpay/ui/components/link';
import { AddressBlock } from '@zkpay/ui/payment/address-block';
import { IdText } from '@zkpay/ui/payment/id-text';
import { PaymentQr } from '@zkpay/ui/payment/payment-qr';
import { cn } from 'cn';
import { InfoIcon, PrinterIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useConfig } from '../config.ts';
import { describeAmount } from '../payments/amounts.ts';
import { checkoutLink, checkoutLinkForQr } from '../payments/links.ts';
import type { PaymentTerms } from '../payments/payment-id.ts';
import { findAsset, networkName } from '../payments/registry.ts';
import type { Warnings } from './create-link.ts';

export interface ShareSheetProps {
  readonly terms: PaymentTerms;
  /** When true, the copy link button uses primary emphasis (e.g. right after creating a link). */
  readonly primaryCopy?: boolean;
  readonly isChannel?: boolean;
}

/** Everything here follows from the id, so no answer of the API can swap a part of it. */
export function ShareSheet({
  terms,
  primaryCopy = false,
  isChannel = terms.amount === undefined,
}: ShareSheetProps): ReactElement {
  const { payHost, registry } = useConfig();
  const { id, network, depositAddress, family, destination } = terms;
  const place = networkName(registry, network);
  const link = checkoutLink(payHost, id);
  const embedSnippet = `<zkpay-channel payment-id="${id}" expected-destination="${destination}"></zkpay-channel>`;

  const hostedLinkBlock = (
    <div className="flex flex-col gap-3 rounded-xl border bg-muted p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">
          {isChannel ? 'Channel page link' : 'Checkout link'}
        </span>
        <ExternalLink href={link} className={cn(TEXT_LINK_CLASSES, 'inline-flex min-h-11 items-center text-sm')}>
          Open payment page
        </ExternalLink>
      </div>
      <CopyValue long className="text-xs text-muted-foreground">
        {link}
      </CopyValue>
      <div className="flex flex-wrap gap-2">
        <CopyButton
          value={link}
          label={isChannel ? 'Copy channel link' : 'Copy checkout link'}
          variant={primaryCopy && !isChannel ? 'default' : 'outline'}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            window.print();
          }}
        >
          <PrinterIcon />
          Print QR poster
        </Button>
      </div>
    </div>
  );

  const qrBlock = (
    <PaymentQr
      address={depositAddress}
      requestUri={checkoutLinkForQr(payHost, id)}
      caption={isChannel ? `Permanent deposit address on ${place}.` : 'Opens the payment page. You can print it.'}
    />
  );

  const addressBlock = (
    <AddressBlock
      address={depositAddress}
      network={place}
      caseSensitive={family === 'solana'}
      copyVariant={primaryCopy && isChannel ? 'default' : 'outline'}
    />
  );

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {isChannel ? (
        <>
          {addressBlock}
          {qrBlock}
          {hostedLinkBlock}
          <Disclosure title="Embed in your app">
            <div className="flex flex-col gap-2 pt-2">
              <p className="text-xs text-muted-foreground">
                Drop this element into your deposit page with <code>@zkpay/checkout/elements</code>.
              </p>
              <pre className="overflow-x-auto rounded-lg border bg-muted p-3 text-xs">
                <code>{embedSnippet}</code>
              </pre>
              <div>
                <CopyButton value={embedSnippet} label="Copy snippet" variant="outline" size="sm" />
              </div>
            </div>
          </Disclosure>
        </>
      ) : (
        <>
          {hostedLinkBlock}
          {qrBlock}
          {addressBlock}
        </>
      )}

      <div className="flex flex-col gap-1.5 border-t pt-4">
        <span className="text-sm font-medium">Payment record</span>
        <IdText id={id} />
      </div>
    </div>
  );
}

export function LinkWarnings({
  terms,
  warnings,
}: {
  readonly terms: PaymentTerms;
  readonly warnings: Warnings;
}): ReactElement {
  const { registry } = useConfig();
  const threshold = findAsset(registry, terms.asset)?.sweepThreshold ?? '';
  const smallest = /^\d+$/.test(threshold)
    ? describeAmount(registry, terms.asset, BigInt(threshold))
    : undefined;
  return (
    <>
      {warnings.map(({ code, message }) => (
        <Alert key={code} variant="info">
          <InfoIcon />
          <AlertDescription>
            {code === 'below_sweep_threshold' && smallest !== undefined
              ? `This is below ${smallest}, the smallest amount that is forwarded on its own. The payment waits at its address until more arrives there or you forward it yourself.`
              : message}
          </AlertDescription>
        </Alert>
      ))}
    </>
  );
}
