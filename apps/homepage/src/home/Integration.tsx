import { CodeBlock } from '@zkpay/site';
import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { readSample } from '../content.ts';
import { DOCS_URL } from '../links.ts';
import { Section } from './Section.tsx';

const NEXT_STEPS = [
  { href: DOCS_URL, title: 'Start with the first guide' },
  { href: `${DOCS_URL}/api`, title: 'See every route of the API' },
  { href: `${DOCS_URL}/agents`, title: 'Let an agent do it' },
];

export function Integration() {
  return (
    <Section
      title="Add it to your product"
      lead="Create a payment, send the customer to checkout, and ship when a signed webhook says that it is paid. Your server needs one package and your wallet address, never a private key."
    >
      <CodeBlock language="ts">{readSample('shop.ts')}</CodeBlock>
      <ul className="not-prose flex flex-wrap gap-x-8 gap-y-5">
        {NEXT_STEPS.map(({ href, title }) => (
          <li key={href}>
            <a className={STANDALONE_LINK_CLASSES} href={href}>
              {title}
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}
