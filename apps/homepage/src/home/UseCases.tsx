import { ArrowRightIcon, CheckIcon } from 'lucide-react';
import { DOCS_URL } from '../links.ts';
import { Section } from './Section.tsx';

const CASES = [
  {
    index: '01',
    title: 'One-time payments',
    description: 'Fixed amount, clear countdown, instant return options, and printable receipt.',
    points: [
      'Fast Return lets small stablecoin buyers return as soon as payment is detected.',
      'Hosted redirect by default, with optional desktop popup mode.',
      'Final fulfillment always waits for signed confirmation webhooks.',
    ],
    linkLabel: 'Checkout guide',
    href: `${DOCS_URL}/checkout-and-embed`,
  },
  {
    index: '02',
    title: 'Payment channels',
    description: 'Give every customer a permanent deposit address with live balance updates.',
    points: [
      'Accept any amount, any number of times, with no memo or destination tag needed.',
      'Drop in a single web component that verifies the address in the browser.',
      'Receive per-transfer webhooks for seen, confirmed, and dropped deposits.',
    ],
    linkLabel: 'Channels guide',
    href: `${DOCS_URL}/payment-channels`,
  },
] as const;

export function UseCases() {
  return (
    <Section
      title="Built for stores and platforms"
      lead="Use one-time checkouts for orders and invoices, or reusable payment channels for customer balances and exchanges."
    >
      <div className="not-prose grid grid-cols-1 divide-y rounded-2xl border bg-card md:grid-cols-2 md:divide-x md:divide-y-0">
        {CASES.map((item) => (
          <div key={item.index} className="flex flex-col justify-between gap-6 p-6 sm:p-7">
            <div className="flex flex-col gap-3">
              <span className="font-mono text-xs font-medium text-muted-foreground">{item.index}</span>
              <h3 className="text-xl font-semibold tracking-tight text-foreground">{item.title}</h3>
              <p className="text-sm text-pretty text-muted-foreground">{item.description}</p>
              <ul role="list" className="mt-2 space-y-2.5 text-sm text-muted-foreground">
                {item.points.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-t pt-2">
              <a
                href={item.href}
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 transition-colors hover:text-primary-hover hover:underline"
              >
                {item.linkLabel}
                <ArrowRightIcon aria-hidden="true" className="size-3.5" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
