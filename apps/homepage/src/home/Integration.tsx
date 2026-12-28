import { CodeBlock } from '@zkpay/site';
import { ArrowUpRightIcon, BookOpenIcon, BotIcon, Code2Icon } from 'lucide-react';
import { readSample } from '../content.ts';
import { DOCS_URL } from '../links.ts';
import { Section } from './Section.tsx';

const NEXT_STEPS = [
  { href: DOCS_URL, title: 'Start with the first guide', icon: BookOpenIcon },
  { href: `${DOCS_URL}/api`, title: 'See every route of the API', icon: Code2Icon },
  { href: `${DOCS_URL}/agents`, title: 'Let an agent do it', icon: BotIcon },
] as const;

export function Integration() {
  return (
    <Section
      title="Add it to your product"
      lead="Create a payment, send the customer to checkout, and ship when a signed webhook says that it is paid. Your server needs one package and your wallet address, never a private key."
    >
      <CodeBlock language="ts">{readSample('shop.ts')}</CodeBlock>
      <ul role="list" className="not-prose mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {NEXT_STEPS.map(({ href, title, icon: Icon }) => (
          <li key={href}>
            <a
              href={href}
              className="group flex h-full min-h-11 flex-col justify-between gap-3 rounded-xl border bg-card p-4 text-sm font-medium text-foreground shadow-xs transition-colors hover:border-primary/50 hover:bg-accent/40"
            >
              <span className="flex items-center justify-between text-muted-foreground">
                <Icon aria-hidden="true" className="size-4 text-primary" />
                <ArrowUpRightIcon
                  aria-hidden="true"
                  className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </span>
              <span className="text-pretty">{title}</span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}
