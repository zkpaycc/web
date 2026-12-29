import { englishMessages } from '@zkpay/i18n';
import { buttonVariants } from '@zkpay/ui/components/button';
import { cn } from 'cn';
import { CheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { DOCS_URL } from '../links.ts';
import { Picture } from './Picture.tsx';
import { Section } from './Section.tsx';
import { Topic, type TopicProps } from './Topic.tsx';

const { arrivals, channel, fastReturn, status, steps } = englishMessages.pay;

function PaidPicture() {
  return (
    <Picture label="The checkout after a payment, with a button back to the shop" className="flex flex-col gap-6 p-6">
      <div>
        <p className="text-sm text-muted-foreground">{status.names.paid}</p>
        <p className="text-3xl font-semibold tracking-tight tabular-nums">25.00 USDC</p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-3 text-sm">
        {[steps.seen, steps.confirmed].map((step) => (
          <p key={step} className="border-t-4 border-success pt-2">
            <CheckIcon className="me-1.5 inline size-4 text-success" />
            {step}
          </p>
        ))}
      </div>
      <span className={cn(buttonVariants({ variant: 'outline' }), 'mt-auto w-full')}>
        {fastReturn.doneReturn('shop.example')}
      </span>
    </Picture>
  );
}

const DEPOSITS = [
  { amount: '50.00', status: arrivals.unconfirmed },
  { amount: '20.00', status: arrivals.confirmed },
  { amount: '55.00', status: arrivals.sent },
];

function DepositsPicture() {
  return (
    <Picture label="The page of a payment channel: three payments received to one address" className="flex flex-col p-6 pb-3">
      <p className="text-sm text-muted-foreground">{channel.totalReceived}</p>
      <p className="text-3xl font-semibold tracking-tight tabular-nums">125.00 USDC</p>
      <div className="mt-4 divide-y text-sm">
        {DEPOSITS.map(({ amount, status }) => (
          <p key={amount} className="flex justify-between gap-4 py-2.5">
            <span className="font-medium tabular-nums">{amount} USDC</span>
            <span className="text-muted-foreground">{status}</span>
          </p>
        ))}
      </div>
    </Picture>
  );
}

interface KindProps extends TopicProps {
  readonly picture: ReactNode;
}

function Kind({ picture, ...topic }: KindProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="*:h-full sm:h-64">{picture}</div>
      <Topic {...topic} />
    </div>
  );
}

export function PaymentKinds() {
  return (
    <Section
      title="One payment, or an address for good"
      lead="Ask for a fixed amount for one order, or give each customer an address that they can pay again and again."
    >
      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <Kind
          picture={<PaidPicture />}
          title="One-time payments"
          link={{ href: `${DOCS_URL}/checkout-and-embed`, title: 'Add a checkout' }}
        >
          The checkout shows the amount, the address and a QR code, and follows the payment. Your customer can go back
          to your shop once the money is seen or confirmed, and a signed webhook tells your server when to ship.
        </Kind>
        <Kind
          picture={<DepositsPicture />}
          title="Payment channels"
          link={{ href: `${DOCS_URL}/payment-channels`, title: 'Set up a payment channel' }}
        >
          For customer balances and top-ups. Your customer keeps one address and sends any amount at any time, with
          no memo or tag to forget. You get a webhook for each transfer.
        </Kind>
      </div>
    </Section>
  );
}
