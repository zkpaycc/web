import { ArrowRightIcon, CheckIcon } from 'lucide-react';
import { DOCS_URL } from '../links.ts';
import { Section } from './Section.tsx';

const CASES = [
  {
    title: 'One-time payments',
    description: 'A fixed amount for one order or invoice, with a receipt at the end.',
    points: [
      'Your customer can go back to your shop once the money is seen or confirmed.',
      'The checkout opens as a page, or in a popup on a desktop.',
      'A signed webhook tells your server when to ship.',
    ],
    linkLabel: 'Add a checkout',
    href: `${DOCS_URL}/checkout-and-embed`,
  },
  {
    title: 'Payment channels',
    description: 'An address for each customer, for balances and top-ups.',
    points: [
      'They send any amount at any time, with no memo or tag to forget.',
      'One HTML element shows the address on your page and checks it first.',
      'You get a webhook for each transfer.',
    ],
    linkLabel: 'Set up a payment channel',
    href: `${DOCS_URL}/payment-channels`,
  },
] as const;

export function UseCases() {
  return (
    <Section
      title="Built for stores and platforms"
      lead="Ask for a fixed amount for one order, or give each customer an address that they can pay again and again."
    >
      <div className="not-prose grid grid-cols-1 divide-y rounded-2xl border bg-card md:grid-cols-2 md:divide-x md:divide-y-0">
        {CASES.map((item) => (
          <div key={item.title} className="flex flex-col justify-between gap-6 p-6 sm:p-7">
            <div className="flex flex-col gap-3">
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
