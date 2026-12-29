import { englishMessages } from '@zkpay/i18n';
import { buttonVariants } from '@zkpay/ui/components/button';
import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { cn } from 'cn';
import { CheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { DOCS_URL } from '../links.ts';
import { Picture } from './Picture.tsx';
import { Section } from './Section.tsx';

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

interface KindProps {
  readonly picture: ReactNode;
  readonly title: string;
  readonly children: ReactNode;
  readonly link: { readonly href: string; readonly title: string };
}

function Kind({ picture, title, children, link }: KindProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="mb-3 *:h-full sm:h-64">{picture}</div>
      <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
      <p className="text-pretty text-muted-foreground">{children}</p>
      <p>
        <a className={STANDALONE_LINK_CLASSES} href={link.href}>
          {link.title}
        </a>
      </p>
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
          The checkout shows the amount, the address and a QR code, and follows the payment until it is confirmed. Then
          it sends your customer back to your shop, and a signed webhook tells your server.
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
