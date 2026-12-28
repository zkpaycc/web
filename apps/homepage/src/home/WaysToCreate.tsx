import { AGENT_PROMPT, CodeBlock } from '@zkpay/site';
import { Prose } from '@zkpay/site/prose';
import { Card, CardContent, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { cn } from 'cn';
import { CREATE_COMMAND } from '../example-payment.ts';
import { CREATE_PAYMENT_URL, DOCS_URL } from '../links.ts';
import { Checkout } from './Checkout.tsx';

function ByHand() {
  return (
    <>
      <ol>
        <li>
          Open <a href={CREATE_PAYMENT_URL}>the payment page</a>, then choose a network, a coin and an amount.
        </li>
        <li>Enter the address of your own wallet, not one from an exchange, and create the link.</li>
        <li>Register the link, so that the money is forwarded to you automatically.</li>
        <li>Send it to your customer, or show them the QR code.</li>
      </ol>
      <p>They pay, and the money arrives in your wallet. You need no account and no code.</p>
    </>
  );
}

function InCode() {
  return (
    <>
      <CodeBlock language="sh">{CREATE_COMMAND}</CodeBlock>
      <p>
        This request works as it is. Put your own wallet address in, then read <a href={DOCS_URL}>the first guide</a>.
      </p>
    </>
  );
}

function ByAnAgent() {
  return (
    <>
      <CodeBlock language="text">{AGENT_PROMPT}</CodeBlock>
      <p>
        Paste it into your coding agent. The docs say <a href={`${DOCS_URL}/agents`}>what to check afterwards</a>.
      </p>
    </>
  );
}

/** All panels share one place, so that the card keeps its height. On a phone it is as tall as the chosen one. */
const WAYS = [
  {
    id: 'hand',
    title: 'By hand',
    content: <ByHand />,
    unlessChosen: 'group-not-has-[[value=hand]:checked]/ways:invisible max-sm:group-not-has-[[value=hand]:checked]/ways:hidden',
  },
  {
    id: 'code',
    title: 'In code',
    content: <InCode />,
    unlessChosen: 'group-not-has-[[value=code]:checked]/ways:invisible max-sm:group-not-has-[[value=code]:checked]/ways:hidden',
  },
  {
    id: 'agent',
    title: 'By an agent',
    content: <ByAnAgent />,
    unlessChosen: 'group-not-has-[[value=agent]:checked]/ways:invisible max-sm:group-not-has-[[value=agent]:checked]/ways:hidden',
  },
];

/** The tabs are radio buttons, which work without JavaScript. They look like a `SegmentedField`. */
function Tabs() {
  return (
    <div
      role="radiogroup"
      aria-label="How do you want to make it?"
      className="grid auto-cols-auto grid-flow-col gap-1 rounded-xl border bg-muted p-1 sm:auto-cols-fr dark:bg-background"
    >
      {WAYS.map(({ id, title }, index) => (
        <label
          key={id}
          className="relative flex min-h-11 items-center justify-center rounded-lg border border-transparent px-1 text-center text-sm font-medium text-muted-foreground transition-colors select-none hover:text-foreground has-checked:border-border has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs contrast-more:has-checked:border-foreground dark:has-checked:bg-accent forced-colors:has-checked:border-[Highlight] forced-colors:has-checked:bg-[Highlight] forced-colors:has-checked:text-[HighlightText] forced-colors:has-checked:forced-color-adjust-none"
        >
          <input
            type="radio"
            name="way"
            value={id}
            defaultChecked={index === 0}
            className="absolute inset-0 cursor-pointer appearance-none rounded-lg"
          />
          {title}
        </label>
      ))}
    </div>
  );
}

export function WaysToCreate() {
  return (
    <section aria-labelledby="ways" className="min-w-0">
      <Card className="group/ways overflow-hidden pb-0 shadow-xl ring-1 ring-border/50">
        <CardHeader className="gap-1">
          <CardTitle id="ways" className="text-lg">
            One payment, three ways to make it
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs />
          <div className="grid grid-cols-1">
            {WAYS.map(({ id, title, content, unlessChosen }) => (
              <div key={id} className={cn('col-start-1 row-start-1 min-w-0', unlessChosen)}>
                <h3 className="sr-only">{title}</h3>
                <Prose className="prose-sm prose-li:my-2.5 [&_pre]:text-xs/normal">{content}</Prose>
              </div>
            ))}
          </div>
        </CardContent>
        <Checkout />
      </Card>
    </section>
  );
}
