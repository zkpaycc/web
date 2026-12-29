import { buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { ArrowRightIcon, CheckIcon, RepeatIcon, ShoppingBagIcon } from 'lucide-react';
import { DOCS_URL } from '../links.ts';
import { Section } from './Section.tsx';

export function UseCases() {
  return (
    <Section
      title="Built for stores and platforms"
      lead="Use one-time checkouts for orders and invoices, or reusable payment channels for customer balances and exchanges."
    >
      <div className="not-prose grid grid-cols-1 gap-5 md:grid-cols-2">
        <Card className="flex flex-col justify-between">
          <CardHeader className="gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-xl border bg-muted text-primary">
              <ShoppingBagIcon aria-hidden="true" className="size-5" />
            </span>
            <CardTitle className="text-xl">One-time payments</CardTitle>
            <CardDescription>
              Fixed amount, clear countdown, instant return options, and printable receipt.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <ul role="list" className="space-y-2.5 text-sm text-muted-foreground">
              <li className="flex items-start gap-2.5">
                <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                <span>Fast Return lets small stablecoin buyers return as soon as payment is detected.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                <span>Popup checkout keeps customers on your site with automatic redirect fallback.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                <span>Final fulfillment always waits for signed confirmation webhooks.</span>
              </li>
            </ul>
            <div className="flex flex-wrap gap-2 pt-1">
              <a href="/demo" className={buttonVariants({ size: 'sm' })}>
                Try store demo
                <ArrowRightIcon aria-hidden="true" className="size-4" />
              </a>
              <a href={`${DOCS_URL}/checkout-and-embed`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                Checkout guide
              </a>
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader className="gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-xl border bg-muted text-primary">
              <RepeatIcon aria-hidden="true" className="size-5" />
            </span>
            <CardTitle className="text-xl">Payment channels</CardTitle>
            <CardDescription>
              Give every customer a permanent deposit address with live balance updates.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <ul role="list" className="space-y-2.5 text-sm text-muted-foreground">
              <li className="flex items-start gap-2.5">
                <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                <span>Accept any amount, any number of times, with no memo or destination tag needed.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                <span>Drop in a single web component that verifies the address in the browser.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                <span>Receive per-transfer webhooks for seen, confirmed, and dropped deposits.</span>
              </li>
            </ul>
            <div className="flex flex-wrap gap-2 pt-1">
              <a href="/demo#channel" className={buttonVariants({ size: 'sm' })}>
                Try channel demo
                <ArrowRightIcon aria-hidden="true" className="size-4" />
              </a>
              <a href={`${DOCS_URL}/payment-channels`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                Channels guide
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}
