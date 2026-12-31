import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { drawQr } from '@zkpay/ui/lib/draw-qr';
import { QrImage } from '@zkpay/ui/payment/qr-image';
import { cn } from 'cn';
import { CheckCircle2Icon, LockIcon, ZapIcon } from 'lucide-react';
import { splitUsdc } from '../amounts.ts';
import { CHECKOUT_URL, EXAMPLE_PAYMENT } from '../example-payment.ts';
import { ArrowLink } from '../parts/ArrowLink.tsx';
import { ChoiceBar } from '../parts/ChoiceBar.tsx';
import { Picture } from './Picture.tsx';

const { paid, fee, received } = splitUsdc(10_000_000n);
const qr = drawQr(CHECKOUT_URL.toUpperCase(), 'L', 2);

const MODES = [
  {
    id: 'single',
    title: 'One-time payment',
    unlessChosen:
      'group-not-has-[[value=single]:checked]/showcase:invisible max-sm:group-not-has-[[value=single]:checked]/showcase:hidden',
  },
  {
    id: 'channel',
    title: 'Payment channel',
    unlessChosen:
      'group-not-has-[[value=channel]:checked]/showcase:invisible max-sm:group-not-has-[[value=channel]:checked]/showcase:hidden',
  },
] as const;

const CHANNEL_TRANSFERS = [
  { amount: '+50.00', state: 'Confirming' },
  { amount: '+20.00', state: 'Confirmed' },
  { amount: '+55.00', state: 'Sent to wallet' },
] as const;

function ShowcaseTabs() {
  return (
    <div role="radiogroup" aria-label="Kinds of payments" className="w-full sm:w-auto sm:min-w-76">
      <ChoiceBar
        name="showcase-mode"
        choices={MODES.map(({ id, title }) => ({ value: id, label: title }))}
        defaultValue={MODES[0].id}
      />
    </div>
  );
}

function OneTimePreview() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[1.25fr_0.75fr] md:divide-x">
      <div className="flex flex-col justify-between gap-5 p-6 sm:p-7 lg:px-9 lg:py-7">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span aria-hidden="true" className="flex items-center gap-1.5">
              <AssetMark symbol="USDC" className="size-6" />
              <ChainMark network={EXAMPLE_PAYMENT.networkName} className="size-6" />
            </span>
            <span className="font-medium text-foreground">
              USDC on {EXAMPLE_PAYMENT.networkName}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <p className="text-4xl font-semibold tracking-[-0.03em] text-foreground tabular-nums sm:text-5xl">
              {paid} <span className="text-2xl font-medium text-muted-foreground">USDC</span>
            </p>
            <p className="text-sm text-muted-foreground">Waiting for transfer on {EXAMPLE_PAYMENT.networkName}</p>
          </div>

          <Picture
            label={`Your customer sends ${paid} USDC, your wallet receives ${received} USDC, and the fee is ${fee} USDC`}
            className="grid grid-cols-1 gap-4 border-y py-4 sm:grid-cols-3"
          >
            <div className="flex flex-col gap-0.5">
              <span className="text-sm text-muted-foreground">Customer sends</span>
              <span className="text-base font-semibold tabular-nums">{paid} USDC</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm text-muted-foreground">Your wallet gets</span>
              <span className="text-base font-semibold text-success tabular-nums">{received} USDC</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm text-muted-foreground">Fee (0.5%)</span>
              <span className="text-base font-semibold tabular-nums">{fee} USDC</span>
            </div>
          </Picture>

          <ul role="list" className="grid grid-cols-1 gap-3 text-sm text-muted-foreground sm:grid-cols-2">
            <li className="flex items-center gap-2.5">
              <ZapIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
              <span>Quick return to your shop</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2Icon aria-hidden="true" className="size-4 shrink-0 text-success" />
              <span>Receipt to print or save</span>
            </li>
          </ul>
        </div>

        <div className="pt-1">
          <ArrowLink href={CHECKOUT_URL}>Open the example checkout</ArrowLink>
        </div>
      </div>

      <div className="flex flex-col items-center justify-center gap-3 border-t bg-muted/30 p-6 sm:p-7 md:border-t-0">
        <QrImage
          drawing={qr}
          label="QR code that opens the example checkout"
          className="size-36 rounded-xl shadow-surface sm:size-40"
        />
        <p className="max-w-52 text-center text-sm text-pretty text-muted-foreground">
          Scan with your phone to open this test checkout.
        </p>
      </div>
    </div>
  );
}

function ChannelPreview() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[1.15fr_0.85fr] md:divide-x">
      <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col gap-4">
          <p className="text-sm font-medium text-muted-foreground">Example channel</p>
          <p className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Base Sepolia address
          </p>
          <div className="rounded-xl border bg-muted/50 px-4 py-3.5 font-mono text-sm/relaxed text-muted-foreground">
            <span className="text-foreground">0x9F3a</span> 6c1e{' '}
            <span className="rounded-sm border-s border-e border-b-2 border-mark-line bg-mark px-1 font-semibold text-foreground">
              7D20
            </span>{' '}
            48aA b71C 02e9 5D44 c8F1 33b0 5e0F
          </div>
          <p className="max-w-md text-base text-pretty text-muted-foreground">
            Your customer can pay to it again and again, and your server hears about each transfer.
          </p>
        </div>

        <div className="pt-1">
          <ArrowLink href="/demo#channel">Try a payment channel</ArrowLink>
        </div>
      </div>

      <div className="flex flex-col justify-center gap-5 border-t bg-muted/30 p-6 sm:p-8 md:border-t-0">
        <div className="grid grid-cols-1 gap-4 border-b pb-4 sm:grid-cols-2">
          <div>
            <p className="text-sm text-muted-foreground">Total received</p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">125.00 USDC</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Payments</p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">3</p>
          </div>
        </div>
        <div className="flex flex-col divide-y text-sm">
          {CHANNEL_TRANSFERS.map(({ amount, state }) => (
            <div key={amount} className="flex items-center justify-between gap-4 py-3">
              <span className="font-semibold tabular-nums">{amount} USDC</span>
              <span className="text-muted-foreground">{state}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ProductShowcase() {
  return (
    <section aria-labelledby="showcase" className="group/showcase relative mx-auto w-full max-w-5xl min-w-0">
      <div className="overflow-hidden rounded-3xl border bg-card shadow-stage">
        <div className="flex flex-col gap-3 border-b bg-muted/30 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <p className="inline-flex items-center gap-2 font-mono text-sm text-muted-foreground">
            <LockIcon aria-hidden="true" className="size-4 shrink-0 text-success" />
            <span>pay.zkpay.cc</span>
          </p>
          <ShowcaseTabs />
        </div>

        <h2 id="showcase" className="sr-only">
          The checkout
        </h2>
        <div className="grid grid-cols-1">
          <div className={cn('col-start-1 row-start-1 min-w-0', MODES[0].unlessChosen)}>
            <h3 className="sr-only">One-time payment</h3>
            <OneTimePreview />
          </div>
          <div className={cn('col-start-1 row-start-1 min-w-0', MODES[1].unlessChosen)}>
            <h3 className="sr-only">Payment channel</h3>
            <ChannelPreview />
          </div>
        </div>
      </div>
    </section>
  );
}
