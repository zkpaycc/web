import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { drawQr } from '@zkpay/ui/lib/draw-qr';
import { QrImage } from '@zkpay/ui/payment/qr-image';
import { splitUsdc } from '../amounts.ts';
import { EXAMPLE_PAYMENT, EXAMPLE_REQUEST } from '../example-payment.ts';
import { PAY_URL } from '../links.ts';
import { NetworkName } from '../names.tsx';

const CHECKOUT_URL = `${PAY_URL}/p/${EXAMPLE_PAYMENT.id}`;
const { paid } = splitUsdc(BigInt(EXAMPLE_REQUEST.amount));

/** Capital letters make a smaller code, and the pay page reads both. */
const qr = drawQr(CHECKOUT_URL.toUpperCase(), 'L', 2);

/** Without the payment address, because somebody could send it real coins on another network. */
export function Checkout() {
  return (
    <div className="flex flex-col gap-4 border-t bg-muted/45 p-(--card-spacing) text-sm contrast-more:bg-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-semibold text-foreground">What your customer sees</h3>
        <a className={STANDALONE_LINK_CLASSES} href={CHECKOUT_URL}>
          Open this payment
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        <QrImage
          drawing={qr}
          label="QR code that opens this payment"
          className="size-34 shrink-0 rounded-xl shadow-xs"
        />
        <div className="flex min-w-36 flex-1 flex-col gap-2">
          <p className="text-2xl font-semibold tracking-tight whitespace-nowrap tabular-nums">
            {paid} <span className="text-lg font-medium text-muted-foreground">{EXAMPLE_REQUEST.asset}</span>
          </p>
          <p className="inline-flex w-fit items-center rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium text-foreground">
            <NetworkName>{EXAMPLE_PAYMENT.networkName}</NetworkName>
          </p>
          <p className="flex items-center gap-2 text-muted-foreground">
            <span className="relative mx-1 inline-flex size-2.5 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex size-full rounded-full bg-primary/50 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2.5 rounded-full bg-primary forced-colors:bg-[CanvasText]" />
            </span>
            Waiting for your payment
          </p>
        </div>
      </div>
    </div>
  );
}
