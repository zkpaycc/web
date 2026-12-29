import { buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { drawQr } from '@zkpay/ui/lib/draw-qr';
import { QrImage } from '@zkpay/ui/payment/qr-image';
import { cn } from 'cn';
import { CheckCircle2Icon, ExternalLinkIcon, QrCodeIcon, ZapIcon } from 'lucide-react';
import { EXAMPLE_PAYMENT } from '../example-payment.ts';
import { PAY_URL } from '../links.ts';
import { NetworkName } from '../names.tsx';

const CHECKOUT_URL = `${PAY_URL}/p/${EXAMPLE_PAYMENT.id}`;
const qr = drawQr(CHECKOUT_URL.toUpperCase(), 'L', 2);

const MODES = [
  {
    id: 'single',
    title: 'One-time checkout',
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
    <div
      role="radiogroup"
      aria-label="Checkout modes"
      className="grid grid-cols-2 gap-1 rounded-xl border bg-muted p-1 dark:bg-background"
    >
      {MODES.map(({ id, title }, index) => (
        <label
          key={id}
          className="relative flex min-h-11 items-center justify-center rounded-lg border border-transparent px-2 text-center text-sm font-medium text-muted-foreground transition-colors select-none hover:text-foreground has-checked:border-border has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs contrast-more:has-checked:border-foreground dark:has-checked:bg-accent forced-colors:has-checked:border-[Highlight] forced-colors:has-checked:bg-[Highlight] forced-colors:has-checked:text-[HighlightText] forced-colors:has-checked:forced-color-adjust-none"
        >
          <input
            type="radio"
            name="showcase-mode"
            value={id}
            defaultChecked={index === 0}
            className="absolute inset-0 cursor-pointer appearance-none rounded-lg"
          />
          {title}
        </label>
      ))}
    </div>
  );
}

function OneTimePreview() {
  return (
    <div className="flex flex-col gap-4 pt-2">
      <div className="flex flex-wrap items-center gap-5 rounded-xl border bg-muted/40 p-4 contrast-more:bg-card">
        <QrImage
          drawing={qr}
          label="QR code that opens the example checkout"
          className="size-28 shrink-0 rounded-xl shadow-xs"
        />
        <div className="flex min-w-40 flex-1 flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">Example checkout</p>
          <p className="text-2xl font-semibold tracking-tight tabular-nums">
            10.00 <span className="text-base font-medium text-muted-foreground">USDC</span>
          </p>
          <p className="inline-flex w-fit items-center rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium">
            <NetworkName>{EXAMPLE_PAYMENT.networkName}</NetworkName>
          </p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex size-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
            Waiting for your payment
          </p>
        </div>
      </div>

      <ul role="list" className="grid grid-cols-1 gap-2 text-sm text-muted-foreground sm:grid-cols-2">
        <li className="flex items-center gap-2">
          <ZapIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
          <span>Fast Return on detection</span>
        </li>
        <li className="flex items-center gap-2">
          <CheckCircle2Icon aria-hidden="true" className="size-4 shrink-0 text-success" />
          <span>Printable receipt built in</span>
        </li>
      </ul>

      <div className="flex flex-wrap gap-2">
        <a
          href={CHECKOUT_URL}
          data-try-popup={CHECKOUT_URL}
          className={cn(buttonVariants({ size: 'sm' }), 'shadow-xs')}
        >
          Open example checkout
          <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
        </a>
        <a href="/demo" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Try live demo
        </a>
      </div>
    </div>
  );
}

function ChannelPreview() {
  return (
    <div className="flex flex-col gap-4 pt-2">
      <div className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-4 contrast-more:bg-card">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium">
            Permanent deposit channel
          </span>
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
            <p className="text-[11px] text-muted-foreground">Deposits</p>
            <p className="text-sm font-semibold tabular-nums">3</p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Network</p>
            <p className="text-sm font-semibold">Base Sepolia</p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <QrCodeIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <span>One reusable address per customer. Every transfer notifies your server.</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <a href="/demo#channel" className={cn(buttonVariants({ size: 'sm' }), 'shadow-xs')}>
          Try channel demo
        </a>
      </div>
    </div>
  );
}

export function ProductShowcase() {
  return (
    <section aria-labelledby="showcase" className="min-w-0">
      <Card className="group/showcase overflow-hidden shadow-xl ring-1 ring-border/50">
        <CardHeader className="gap-1 pb-2">
          <CardTitle id="showcase" className="text-lg">
            One checkout, two ways to accept money
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ShowcaseTabs />
          <div className="grid grid-cols-1">
            <div className={cn('col-start-1 row-start-1 min-w-0', MODES[0].unlessChosen)}>
              <h3 className="sr-only">One-time checkout</h3>
              <OneTimePreview />
            </div>
            <div className={cn('col-start-1 row-start-1 min-w-0', MODES[1].unlessChosen)}>
              <h3 className="sr-only">Payment channel</h3>
              <ChannelPreview />
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
