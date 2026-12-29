import { ArrowRightIcon } from 'lucide-react';
import { DOCS_URL, EXPLORER_URL } from '../links.ts';
import { Section } from './Section.tsx';

const STEPS = [
  {
    index: '01',
    title: 'Keep your payment ids',
    body: 'Store them in your own database, or download all of them from the dashboard.',
  },
  {
    index: '02',
    title: 'Use any wallet',
    body: "Run our open-source tool, or open the payment in the explorer. The wallet needs a little of the network's own coin.",
  },
  {
    index: '03',
    title: 'The contract pays you',
    body: 'Your wallet is part of the payment address. Apart from the 0.5% fee, the money can go nowhere else.',
  },
] as const;

export function Recovery() {
  return (
    <Section
      title="You can collect your money without us."
      lead="The contracts don't need our servers. If zkpay disappeared tomorrow, your payment ids would be enough to collect every payment."
    >
      <div className="not-prose grid grid-cols-1 divide-y rounded-2xl border bg-card md:grid-cols-3 md:divide-x md:divide-y-0">
        {STEPS.map(({ index, title, body }) => (
          <div key={index} className="flex flex-col gap-2.5 p-6">
            <span className="font-mono text-xs font-medium text-muted-foreground">{index}</span>
            <h3 className="text-base font-semibold tracking-tight text-foreground">{title}</h3>
            <p className="text-sm text-pretty text-muted-foreground">{body}</p>
          </div>
        ))}
      </div>
      <div className="not-prose mt-6 flex flex-wrap items-center gap-6">
        <a
          href={`${DOCS_URL}/recovery`}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 transition-colors hover:text-primary-hover hover:underline"
        >
          Read the recovery guide
          <ArrowRightIcon aria-hidden="true" className="size-3.5" />
        </a>
        <a
          href={EXPLORER_URL}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          Open the explorer
          <ArrowRightIcon aria-hidden="true" className="size-3.5" />
        </a>
      </div>
    </Section>
  );
}
