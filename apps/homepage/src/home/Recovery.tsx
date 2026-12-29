import { buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { ArrowRightIcon, DownloadIcon, KeyRoundIcon, SendIcon } from 'lucide-react';
import { DOCS_URL, EXPLORER_URL } from '../links.ts';
import { Section } from './Section.tsx';

const STEPS = [
  {
    icon: DownloadIcon,
    title: '1. Keep your payment IDs',
    body: 'Download your recovery kit anytime from the dashboard, or store payment IDs in your own database.',
  },
  {
    icon: KeyRoundIcon,
    title: '2. Use any gas wallet',
    body: 'Run the open-source recovery tool or open the explorer with any wallet to pay network gas. Hardware wallets work too.',
  },
  {
    icon: SendIcon,
    title: '3. Funds arrive in your wallet',
    body: 'The contract only sends to the destination locked inside the payment ID. Nobody can redirect it.',
  },
] as const;

export function Recovery() {
  return (
    <Section
      title="You can collect your money without us."
      lead="The contracts never depend on our servers. If zkpay disappeared tomorrow, your payment IDs remain enough to collect every deposit."
    >
      <div className="not-prose grid grid-cols-1 gap-4 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, body }) => (
          <Card key={title}>
            <CardContent className="flex flex-col gap-3 pt-6">
              <span className="inline-flex size-9 items-center justify-center rounded-lg border bg-muted text-primary">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <h3 className="text-base font-semibold text-foreground">{title}</h3>
              <p className="text-sm text-pretty text-muted-foreground">{body}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="not-prose mt-6 flex flex-wrap gap-3">
        <a href={`${DOCS_URL}/recovery`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Read the recovery guide
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </a>
        <a href={EXPLORER_URL} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          Open the explorer
        </a>
      </div>
    </Section>
  );
}
