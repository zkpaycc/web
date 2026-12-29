import { markedGroup } from '@zkpay/core';
import { englishMessages } from '@zkpay/i18n';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { Badge } from '@zkpay/ui/components/badge';
import { buttonVariants } from '@zkpay/ui/components/button';
import { drawQr } from '@zkpay/ui/lib/draw-qr';
import { QrImage } from '@zkpay/ui/payment/qr-image';
import { cn } from 'cn';
import { CopyIcon } from 'lucide-react';
import { splitUsdc } from '../amounts.ts';
import { CHECKOUT_URL, EXAMPLE_PAYMENT, EXAMPLE_REQUEST } from '../example-payment.ts';
import { Picture } from './Picture.tsx';

const { pay, ui } = englishMessages;
const { address, networkName } = EXAMPLE_PAYMENT;
const { groups, index: marked } = markedGroup(address);
const waiting = pay.status.cards.waiting;
const amount = `${splitUsdc(BigInt(EXAMPLE_REQUEST.amount)).paid} USDC`;
const qr = drawQr(CHECKOUT_URL.toUpperCase(), 'L', 3);

function Amount() {
  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-4xl border py-1 ps-1.5 pe-3 text-sm font-medium">
          <ChainMark network={networkName} />
          {pay.amount.only('USDC', networkName)}
        </span>
        <Badge variant="warning">{ui.testnet}</Badge>
      </p>
      <p>
        <span className="block text-sm font-medium text-muted-foreground">{pay.amount.send}</span>
        <span className="text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{amount}</span>
      </p>
    </div>
  );
}

function Address() {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{ui.addressLabel(networkName)}</p>
      <div className="flex flex-col gap-3 rounded-xl border bg-muted p-3 sm:p-4">
        <p className="font-mono text-base/loose">
          {groups.map((group, index) => (
            <span
              key={index}
              className={cn(
                'me-2 inline-block',
                index === marked && '-ms-1.25 me-0.75 rounded-sm border-x border-b-2 border-mark-line bg-mark px-1 leading-normal font-semibold',
              )}
            >
              {group}
            </span>
          ))}
        </p>
        <span className={cn(buttonVariants(), 'w-full group-hover:bg-primary-hover')}>
          <CopyIcon />
          {ui.copyAddress(networkName)}
        </span>
      </div>
      <p className="text-sm text-pretty text-muted-foreground">{ui.checkMarkedGroup(groups[marked] ?? '')}</p>
    </div>
  );
}

function Status() {
  const { happened, next } = waiting();
  return (
    <div className="flex items-start gap-3 border-t px-5 py-4 text-sm sm:px-8">
      <span className="mt-1.25 size-2.5 shrink-0 rounded-full bg-primary forced-colors:bg-[CanvasText]" />
      <span>
        <span className="block font-medium">{happened}</span>
        <span className="text-pretty text-muted-foreground">{next}</span>
      </span>
    </div>
  );
}

/** The checkout as `apps/pay` draws it, with its texts. Its QR code opens the real one. */
export function CheckoutPicture() {
  return (
    <Picture
      label={`Open the checkout of an example payment of ${amount} on ${networkName}`}
      className="overflow-hidden shadow-2xl shadow-foreground/15 transition-colors group-hover:border-primary dark:shadow-none"
    >
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6 p-5 sm:p-8 lg:p-10">
          <Amount />
          <Address />
        </div>
        <div className="hidden flex-col items-center justify-center gap-4 border-s bg-muted/50 p-8 text-center md:flex">
          <QrImage drawing={qr} label="QR code that opens this checkout" />
          <p className="text-sm text-pretty text-muted-foreground">Scan it to open this checkout on your phone.</p>
        </div>
      </div>
      <Status />
    </Picture>
  );
}
