import {
  AlertCircleIcon,
  ArrowRightIcon,
  BookOpenIcon,
  Code2Icon,
  FileCode2Icon,
  InfoIcon,
  LayersIcon,
  RepeatIcon,
  RocketIcon,
  ShieldAlertIcon,
  WebhookIcon,
  type LucideIcon,
} from 'lucide-react';
import { DESCRIPTION, openNetworkNames } from '@zkpay/site';
import { CodeBlock } from '@zkpay/site/code-block';
import { Heading } from '@zkpay/site/heading';
import { Prose } from '@zkpay/site/prose';
import { Opening } from '@zkpay/site/text-page';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { buttonVariants } from '@zkpay/ui/components/button';
import { API_PATH } from './paths.ts';

const REQUEST = `curl https://api.zkpay.cc/v2/payments \\
  -H "Content-Type: application/json" \\
  -d '{
    "network": "base-sepolia",
    "asset": "USDC",
    "amount": "10000000",
    "destination": "0xYourWallet"
  }'`;

const RESPONSE = `{
  "id": "zkpay1qgqs...",
  "status": "waiting",
  "amount": "10000000",
  "network": "eip155:84532",
  "deposit_address": "0x5cE1...",
  "checkout_url": "https://pay.zkpay.cc/p/zkpay1qgqs..."
}`;

interface Topic {
  readonly href: string;
  readonly title: string;
  readonly text: string;
  readonly Icon: LucideIcon;
}

const TASKS: readonly Topic[] = [
  {
    href: '/checkout-and-embed',
    title: 'Add a checkout',
    text: 'Redirect to the hosted page, open it in a popup, or show the payment on your own page.',
    Icon: LayersIcon,
  },
  {
    href: '/payment-channels',
    title: 'Take repeated deposits',
    text: 'Give each customer one address that they can pay again and again.',
    Icon: RepeatIcon,
  },
  {
    href: '/webhooks',
    title: 'Get told about payments',
    text: 'Receive a signed event for each change, and fulfil the order when the money is confirmed.',
    Icon: WebhookIcon,
  },
  {
    href: '/payment-statuses',
    title: 'Handle every outcome',
    text: 'Know what to do when a customer pays late, too little, too much or in another coin.',
    Icon: ShieldAlertIcon,
  },
  {
    href: '/integrations',
    title: 'Start from your framework',
    text: 'Complete routes for Next.js, Express, Hono, Python, Go and PHP.',
    Icon: Code2Icon,
  },
  {
    href: '/go-live',
    title: 'Go live',
    text: 'A checklist for your destinations, keys, webhooks and fulfilment.',
    Icon: RocketIcon,
  },
];

const REFERENCES: readonly Topic[] = [
  { href: API_PATH, title: 'API reference', text: 'Every route and webhook event, with samples.', Icon: FileCode2Icon },
  { href: '/errors', title: 'Error codes', text: 'What each code means and how to fix it.', Icon: AlertCircleIcon },
  {
    href: 'https://github.com/zkpaycc/ts-sdk',
    title: 'TypeScript SDK',
    text: 'Create, check and embed payments from Node.js and the browser.',
    Icon: Code2Icon,
  },
  {
    href: 'https://github.com/zkpaycc/spec',
    title: 'Payment id format',
    text: 'The open format behind every payment id and address.',
    Icon: BookOpenIcon,
  },
];

const STEPS: readonly { readonly title: string; readonly text: string }[] = [
  { title: 'Your server creates a payment', text: 'It names the network, the coin, the amount and your wallet.' },
  { title: 'Your customer pays', text: 'They send the coins to an address that belongs to this payment only.' },
  { title: 'The contract pays you', text: 'It forwards the money to your wallet, minus the 0.5% fee. It can pay nobody else.' },
  { title: 'You get a signed event', text: 'Your server checks the signature and fulfils the order.' },
];

function TopicLinks({ topics }: { readonly topics: readonly Topic[] }) {
  return (
    <ul role="list" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {topics.map(({ href, title, text, Icon }) => (
        <li
          key={href}
          className="group/topic relative flex flex-col gap-3 rounded-2xl border bg-card p-5 pe-12 shadow-surface transition-[border-color,box-shadow] duration-200 ease-out hover:border-primary/50 hover:shadow-stage sm:flex-row sm:gap-4"
        >
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border bg-muted/60 text-primary"
          >
            <Icon className="size-4.5" />
          </span>
          <div className="min-w-0">
            <a href={href} className="rounded-xs text-lg font-semibold tracking-tight after:absolute after:inset-0">
              {title}
            </a>
            <p className="mt-1 text-sm text-pretty text-muted-foreground">{text}</p>
          </div>
          <ArrowRightIcon
            aria-hidden="true"
            className="absolute inset-e-5 top-6.5 size-4 text-muted-foreground transition-transform duration-200 ease-out group-hover/topic:translate-x-0.5 group-hover/topic:text-primary rtl:group-hover/topic:-translate-x-0.5"
          />
        </li>
      ))}
    </ul>
  );
}

export function Overview() {
  return (
    <div className="flex flex-col gap-14">
      <div className="lg:pt-4">
        <Opening className="max-w-3xl prose-h1:text-4xl/[1.05] prose-h1:tracking-[-0.035em] sm:prose-h1:text-5xl/[1.05]">
          <h1>Accept crypto payments</h1>
          <p>{DESCRIPTION}</p>
        </Opening>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="/quickstart" className={buttonVariants({ size: 'lg' })}>
            Create a test payment
          </a>
          <a href={API_PATH} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            API reference
          </a>
        </div>
      </div>
      <Alert role="note" aria-label="Note" variant="info">
        <InfoIcon />
        <AlertDescription>
          Only testnets are open today: {openNetworkNames()}. Mainnet is coming soon, with the same API.
        </AlertDescription>
      </Alert>
      <section>
        <Prose className="mb-5 max-w-3xl">
          <Heading title="One request is enough" />
          <p>
            No account and no API key: name your wallet, and the response holds a checkout page for your customer. An
            amount is in the smallest unit of the coin, so 10 USDC on Base is <code>10000000</code>.
          </p>
        </Prose>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CodeBlock language="sh" title="Request">
            {REQUEST}
          </CodeBlock>
          <CodeBlock language="json" title="Response">
            {RESPONSE}
          </CodeBlock>
        </div>
      </section>
      <section>
        <Prose className="mb-5">
          <Heading title="How a payment works" />
        </Prose>
        <ol role="list" className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ title, text }) => (
            <li key={title} className="border-t-2 border-primary pt-3">
              <p className="font-medium text-balance">{title}</p>
              <p className="mt-1 text-sm text-pretty text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <Prose className="mb-5">
          <Heading title="What do you want to do?" />
        </Prose>
        <TopicLinks topics={TASKS} />
      </section>
      <section>
        <Prose className="mb-5">
          <Heading title="Look something up" />
        </Prose>
        <TopicLinks topics={REFERENCES} />
      </section>
    </div>
  );
}
