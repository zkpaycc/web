import { drawQr } from '@zkpay/ui/lib/draw-qr';
import { QrImage } from '@zkpay/ui/payment/qr-image';
import { cn } from 'cn';
import { CheckCircle2Icon, LockIcon, WalletIcon, ZapIcon } from 'lucide-react';
import { splitUsdc } from '../amounts.ts';
import { CHECKOUT_URL, EXAMPLE_PAYMENT } from '../example-payment.ts';
import { NetworkName } from '../names.tsx';
import { ArrowLink } from '../parts/ArrowLink.tsx';
import { ChoiceBar } from '../parts/ChoiceBar.tsx';
import { Picture } from './Picture.tsx';

const { received } = splitUsdc(10_000_000n);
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

function ShowcaseTabs() {
  return (
    <div role="radiogroup" aria-label="Kinds of payments">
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-5 rounded-xl border bg-muted/35 p-4 contrast-more:bg-card sm:p-5">
        <QrImage
          drawing={qr}
          label="QR code that opens the example checkout"
          className="size-28 shrink-0 rounded-xl shadow-xs sm:size-42"
        />
        <div className="flex min-w-40 flex-1 flex-col gap-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground">Example checkout</p>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            10.00 <span className="text-base font-medium text-muted-foreground">USDC</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium">
              <NetworkName>{EXAMPLE_PAYMENT.networkName}</NetworkName>
            </span>{' '}
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
              Waiting
            </span>
          </div>
        </div>
      </div>

      <ul role="list" className="grid grid-cols-1 gap-2 text-xs text-muted-foreground sm:grid-cols-2 sm:text-sm">
        <li className="flex items-center gap-2">
          <ZapIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
          <span>Quick return to your shop</span>
        </li>
        <li className="flex items-center gap-2">
          <CheckCircle2Icon aria-hidden="true" className="size-4 shrink-0 text-success" />
          <span>Receipt to print or save</span>
        </li>
      </ul>

      <div className="border-t pt-2">
        <ArrowLink href={CHECKOUT_URL}>Open the example checkout</ArrowLink>
      </div>
    </div>
  );
}

function ChannelPreview() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3.5 rounded-xl border bg-muted/35 p-4 contrast-more:bg-card sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium">
            Example channel
          </span>{' '}
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
            <span className="size-2 rounded-full bg-success" aria-hidden="true" />
            Live
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 rounded-lg border bg-card p-3 sm:grid-cols-3 sm:gap-2">
          <div>
            <p className="text-[11px] text-muted-foreground">Total received</p>
            <p className="text-sm font-semibold tabular-nums">125.00 USDC</p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Payments</p>
            <p className="text-sm font-semibold tabular-nums">3</p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Network</p>
            <p className="text-sm font-semibold">Base Sepolia</p>
          </div>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5 font-mono text-xs text-muted-foreground">
          <span className="text-foreground">0x9F3a</span> 6c1e{' '}
          <span className="rounded-sm border-b-2 border-mark-line bg-mark px-1 font-semibold text-foreground">7D20</span>{' '}
          48aA ... 5e0F
        </div>
      </div>

      <p className="text-xs text-muted-foreground sm:text-sm">
        Your customer can pay to it again and again, and your server hears about each transfer.
      </p>

      <div className="border-t pt-2">
        <ArrowLink href="/demo#channel">Try a payment channel</ArrowLink>
      </div>
    </div>
  );
}

function WalletNotice() {
  return (
    <Picture
      label={`${received} USDC arrives in your wallet`}
      className={cn(
        'absolute inset-e-6 -bottom-7 hidden items-center gap-3 rounded-2xl border bg-card py-3 ps-3 pe-5 shadow-xl shadow-foreground/10 sm:flex',
        'group-not-has-[[value=single]:checked]/showcase:hidden',
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-success-subtle text-success">
        <WalletIcon className="size-5" />
      </span>
      <span className="flex flex-col">
        <span className="font-semibold tracking-tight tabular-nums">+{received} USDC</span>
        <span className="text-xs text-muted-foreground">in your wallet</span>
      </span>
    </Picture>
  );
}

export function ProductShowcase() {
  return (
    <section aria-labelledby="showcase" className="group/showcase relative min-w-0">
      <div className="overflow-hidden rounded-2xl border bg-card shadow-2xl ring-1 shadow-foreground/5 ring-border/40">
        <div className="flex items-center justify-between gap-3 border-b bg-muted/40 px-4 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-border" />
            <span className="size-2.5 rounded-full bg-border" />
            <span className="size-2.5 rounded-full bg-border" />
          </div>
          <p className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-0.5 font-mono text-[11px] text-muted-foreground">
            <LockIcon aria-hidden="true" className="size-3 text-success" />
            pay.zkpay.cc
          </p>
          <span className="w-10" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <h2 id="showcase" className="sr-only">
            The checkout
          </h2>
          <ShowcaseTabs />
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
      </div>
      <WalletNotice />
    </section>
  );
}
