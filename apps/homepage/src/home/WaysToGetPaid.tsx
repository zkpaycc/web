import { cn } from 'cn';
import type { ReactNode } from 'react';
import { CREATE_PAYMENT_URL, DASHBOARD_URL, DOCS_URL } from '../links.ts';
import { ArrowLink } from './ArrowLink.tsx';
import { ChannelPicture, CheckoutPicture, DashboardPicture, LinkPicture } from './pictures.tsx';
import { SectionHead } from './SectionHead.tsx';

interface Way {
  readonly title: string;
  readonly body: string;
  readonly picture: ReactNode;
  readonly link: string;
  readonly href: string;
  readonly isWide: boolean;
}

const WAYS: readonly Way[] = [
  {
    title: 'Send a link',
    body: 'Enter an amount and your wallet address, and share the link. You need no website and no account.',
    picture: <LinkPicture />,
    link: 'Create a payment link',
    href: CREATE_PAYMENT_URL,
    isWide: false,
  },
  {
    title: 'Add a checkout to your shop',
    body: 'Your customer pays and comes back to your shop. A signed webhook tells your server when to ship.',
    picture: <CheckoutPicture />,
    link: 'Add a checkout',
    href: `${DOCS_URL}/checkout-and-embed`,
    isWide: true,
  },
  {
    title: 'Give each customer an address',
    body: 'For balances and top-ups. They can pay any amount, again and again, with no memo or tag to forget.',
    picture: <ChannelPicture />,
    link: 'Set up a payment channel',
    href: `${DOCS_URL}/payment-channels`,
    isWide: true,
  },
  {
    title: 'Keep track of everything',
    body: 'With an account, you can search and export the payments you create with it, and share them with your team.',
    picture: <DashboardPicture />,
    link: 'Open the dashboard',
    href: DASHBOARD_URL,
    isWide: false,
  },
];

export function WaysToGetPaid() {
  return (
    <section className="py-14 sm:py-20 lg:py-28">
      <SectionHead title={['Start with a link.', 'Add code when you need it.']}>
        Share a link today, or connect your shop or app. Either way, the contract pays your own wallet.
      </SectionHead>
      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:mt-14 lg:grid-cols-12 lg:gap-6">
        {WAYS.map(({ title, body, picture, link, href, isWide }) => (
          <article
            key={title}
            className={cn(
              '@container flex min-w-0 flex-col overflow-hidden rounded-3xl border bg-card shadow-xs',
              isWide ? 'lg:col-span-7' : 'lg:col-span-5',
            )}
          >
            <div className="hidden h-60 overflow-hidden border-b bg-picture sm:h-80 @3xs:block">{picture}</div>
            <div className="flex flex-1 flex-col items-start px-6 pt-5 pb-4 sm:p-8">
              <h3 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h3>
              <p className="my-2 max-w-lg text-pretty text-muted-foreground">{body}</p>
              <ArrowLink href={href} className="mt-auto">
                {link}
              </ArrowLink>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
