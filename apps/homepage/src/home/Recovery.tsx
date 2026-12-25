import type { ReactElement } from 'react';
import { Code } from '@zkpay/site';
import { RECOVER_CLI } from '@zkpay/ui';
import { DOCS_URL } from '../links.ts';
import { Section } from './Section.tsx';

export function Recovery(): ReactElement {
  return (
    <Section
      title="You can collect your money without us."
      lead="The contracts don't need our servers. If zkpay disappeared tomorrow, the payment id and one command would still make the contract pay you."
    >
      <Code language="sh">{`${RECOVER_CLI} sweep zkpay1... \\\n  --rpc https://sepolia.base.org --key prompt`}</Code>
      <p>
        The command asks for the key of a wallet that pays the network fee. That can be any wallet, and the money still
        goes to yours. With a hardware wallet, use <code>--print-unsigned</code> instead of a key. The{' '}
        <a href={`${DOCS_URL}/recovery`}>recovery guide</a> also says how to do it by hand.
      </p>
    </Section>
  );
}
