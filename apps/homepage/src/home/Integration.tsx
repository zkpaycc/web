import type { ReactElement } from 'react';
import { Code } from '@zkpay/site';
import { readSample } from '../content.ts';
import { DOCS_URL } from '../links.ts';
import { Section } from './Section.tsx';

export function Integration(): ReactElement {
  return (
    <Section
      title="Add it to your product"
      lead="Create a payment, send the customer to checkout, and ship when a signed webhook says that it is paid. Your server needs one package and your wallet address, never a private key."
    >
      <Code language="ts">{readSample('shop.ts')}</Code>
      <ul className="home-links">
        <li>
          <a href={DOCS_URL}>Start with the first guide</a>
        </li>
        <li>
          <a href={`${DOCS_URL}/api`}>See every route of the API</a>
        </li>
        <li>
          <a href={`${DOCS_URL}/agents`}>Let an agent do it</a>
        </li>
      </ul>
    </Section>
  );
}
