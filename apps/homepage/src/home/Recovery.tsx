import { CodeBlock } from '@zkpay/site';
import { InlineCode } from '@zkpay/site/inline-code';
import { RECOVER_CLI } from '@zkpay/ui/lib/recover-cli';
import { DOCS_URL } from '../links.ts';
import { Section } from './Section.tsx';

export function Recovery() {
  return (
    <Section
      title="You can collect your money without us."
      lead="The contracts don't need our servers. If zkpay disappeared tomorrow, the payment id and one command would still make the contract pay you."
    >
      <CodeBlock language="sh">
        {`${RECOVER_CLI} sweep zkpay1... \\\n  --rpc https://sepolia.base.org --key prompt`}
      </CodeBlock>
      <p>
        The command asks for the key of a wallet that pays the network fee. That can be any wallet, and the money still
        goes to yours. With a hardware wallet, use <InlineCode>--print-unsigned</InlineCode> instead of a key. The{' '}
        <a href={`${DOCS_URL}/recovery`}>recovery guide</a> also says how to do it by hand.
      </p>
    </Section>
  );
}
