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
    <div className="flex flex-col gap-4 border-t px-(--card-spacing) pt-(--card-spacing) text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-semibold">What your customer sees</h3>
        <a className={STANDALONE_LINK_CLASSES} href={CHECKOUT_URL}>
          Open this payment
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        <QrImage
          drawing={qr}
          label="QR code that opens this payment"
          className="size-34 shrink-0 rounded-lg"
        />
        <div className="flex min-w-36 flex-1 flex-col gap-1.5">
          <p className="text-2xl font-semibold tracking-tight whitespace-nowrap">
            {paid} <span className="text-lg text-muted-foreground">{EXAMPLE_REQUEST.asset}</span>
          </p>
          <p>
            <NetworkName>{EXAMPLE_PAYMENT.networkName}</NetworkName>
          </p>
          <p className="flex items-center gap-2 text-muted-foreground">
            <span aria-hidden="true" className="mx-1.25 size-2.5 shrink-0 rounded-full bg-primary forced-colors:bg-[CanvasText]" />
            Waiting for your payment
          </p>
        </div>
      </div>
    </div>
  );
}
