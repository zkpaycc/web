import { englishMessages } from '@zkpay/i18n';
import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { HALF_PATH, HALF_TURN } from '@zkpay/ui/brand/mark';
import { buttonVariants } from '@zkpay/ui/components/button';
import { cn } from 'cn';
import { CheckIcon, CopyIcon, WebhookIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Picture } from './Picture.tsx';

const { arrivals, channel, receipt, status, steps } = englishMessages.pay;

function Panel({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('rounded-2xl border bg-card text-card-foreground shadow-stage', className)}
      {...props}
    />
  );
}

function Logo({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('shrink-0 fill-current', className)}>
      <path d={HALF_PATH} />
      <path d={HALF_PATH} transform={HALF_TURN} />
    </svg>
  );
}

export function LinkPicture() {
  return (
    <Picture
      label="A chat in which a shop sends a payment link for 25 USDC"
      className="flex h-full flex-col justify-center gap-2 px-6 text-sm sm:justify-end sm:gap-2.5 sm:p-8"
    >
      <p className="max-w-[85%] self-start rounded-2xl rounded-es-md border bg-card px-4 py-2.5 shadow-surface">
        Can I pay in USDC?
      </p>
      <div className="w-64 max-w-full shrink-0 self-end overflow-hidden rounded-2xl rounded-ee-md bg-primary text-primary-foreground shadow-stage">
        <div className="m-1.5 flex items-center gap-3 rounded-xl bg-card p-3 text-card-foreground">
          <span className="flex size-11 items-center justify-center rounded-lg bg-foreground text-background">
            <Logo className="size-5" />
          </span>
          <span className="flex flex-col">
            <span className="text-base font-semibold tabular-nums">25.00 USDC</span>
            <span className="text-sm text-muted-foreground">pay.zkpay.cc</span>
          </span>
        </div>
        <p className="px-4 pt-1 pb-3">Sure, here is the link.</p>
      </div>
      <p className="max-w-[85%] self-start rounded-2xl rounded-es-md border bg-card px-4 py-2.5 shadow-surface">
        Paid. Thanks!
      </p>
    </Picture>
  );
}

export function CheckoutPicture() {
  return (
    <Picture
      label="The checkout after a payment of 25 USDC, and the webhook that tells the shop to ship order 1042"
      className="flex h-full items-end justify-center gap-6 px-6 @md:px-10"
    >
      <Panel className="flex w-full max-w-80 min-w-0 flex-col gap-5 rounded-b-none border-b-0 p-6 pb-7">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full border border-success/30 bg-success-subtle text-success">
            <CheckIcon className="size-5" />
          </span>
          <span className="flex flex-col">
            <span className="text-sm text-muted-foreground">{status.names.paid}</span>
            <span className="text-2xl/tight font-semibold tracking-tight tabular-nums">25.00 USDC</span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          {[steps.seen, steps.confirmed].map((step) => (
            <span key={step} className="border-t-4 border-success pt-2">
              {step}
            </span>
          ))}
        </div>
        <span className={cn(buttonVariants(), 'w-full')}>{receipt.returnTo('shop.example')}</span>
      </Panel>
      <Panel className="mb-20 hidden w-56 shrink-0 flex-col gap-3 p-4 text-sm sm:@md:flex">
        <span className="flex items-center gap-2 text-muted-foreground">
          <WebhookIcon className="size-4 text-primary" />
          <span className="font-mono text-sm">payment.confirmed</span>
        </span>
        <span className="flex items-center justify-between gap-3">
          <span className="font-medium">Order 1042</span>
          <span className="font-medium text-success">Ship it</span>
        </span>
      </Panel>
    </Picture>
  );
}

const DEPOSITS = [
  { amount: '50.00', state: arrivals.unconfirmed },
  { amount: '20.00', state: arrivals.confirmed },
  { amount: '55.00', state: arrivals.sent },
];

export function ChannelPicture() {
  return (
    <Picture
      label="A customer's own payment address, with three payments that add up to 125 USDC"
      className="flex h-full items-end justify-center px-6 @md:px-10"
    >
      <Panel className="grid w-full max-w-xl rounded-b-none border-b-0 sm:@md:grid-cols-2 sm:@md:divide-x">
        <div className="flex flex-col gap-4 p-6 max-sm:hidden @max-md:hidden">
          <span className="text-sm font-medium">Add funds</span>
          <span className="rounded-xl border bg-muted/65 p-3.5 font-mono text-sm/relaxed">
            0x9F3a 6c1e{' '}
            <span className="rounded-sm border-s border-e border-b-2 border-mark-line bg-mark px-1 font-semibold">
              7D20
            </span>{' '}
            48aA b71C 02e9 5D44 c8F1 33b0 5e0F
          </span>
          <span className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}>
            <CopyIcon />
            Copy address
          </span>
        </div>
        <div className="flex flex-col px-6 pt-5 pb-3 sm:pt-6">
          <span className="text-sm text-muted-foreground">{channel.totalReceived}</span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums @xl:text-3xl">125.00 USDC</span>
          <span className="mt-3 flex flex-col divide-y text-sm">
            {DEPOSITS.map(({ amount, state }) => (
              <span key={amount} className="flex justify-between gap-4 py-2.5">
                <span className="font-medium tabular-nums">+{amount}</span>
                <span className="text-muted-foreground">{state}</span>
              </span>
            ))}
          </span>
        </div>
      </Panel>
    </Picture>
  );
}

const PAYMENTS = [
  { reference: 'Order 1044', coin: 'USDT', amount: '180.00', tone: 'text-muted-foreground', state: 'Waiting' },
  { reference: 'Order 1043', coin: 'USDC', amount: '64.50', tone: 'text-success font-medium', state: status.names.paid },
  { reference: 'Order 1042', coin: 'USDC', amount: '25.00', tone: 'text-success font-medium', state: status.names.paid },
  { reference: 'Order 1041', coin: 'USDT', amount: '310.00', tone: 'text-success font-medium', state: status.names.paid },
] as const;

export function DashboardPicture() {
  return (
    <Picture
      label="The list of payments in the dashboard, with the status of each"
      className="flex h-full items-end ps-6 sm:ps-8"
    >
      <Panel className="w-full rounded-e-none rounded-b-none border-e-0 border-b-0">
        <p className="border-b px-5 py-3.5 text-sm font-semibold">Payments</p>
        <div className="flex flex-col divide-y text-sm">
          {PAYMENTS.map(({ reference, coin, amount, tone, state }) => (
            <span
              key={reference}
              className="grid grid-cols-[1fr_auto_4.5rem] items-center gap-3 py-3 ps-5 pe-4 max-sm:last:hidden @xs:gap-4"
            >
              <span className="truncate font-medium">{reference}</span>
              <span className="flex items-center gap-2 tabular-nums">
                {amount}
                <AssetMark symbol={coin} className="size-4 @max-xs:hidden" />
              </span>
              <span className={cn('justify-self-end', tone)}>{state}</span>
            </span>
          ))}
        </div>
      </Panel>
    </Picture>
  );
}
