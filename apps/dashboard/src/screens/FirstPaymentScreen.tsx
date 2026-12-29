import { Badge } from '@zkpay/ui/components/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { ExternalLink } from '@zkpay/ui/components/link';
import { ArrowRightIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { AppLink } from '../components/AppLink.tsx';
import { Page } from '../components/Page.tsx';
import { useConfig } from '../config.ts';

export function FirstPaymentScreen(): ReactElement {
  const { payHost } = useConfig();
  return (
    <Page
      title="Step 2 of 2: Try it in test mode"
      intro="Your destinations are active now. Create a test link and pay it yourself, with coins that are worth nothing. You see what your customer sees, and how the money reaches you."
    >
      <Card className="max-w-2xl">
        <CardHeader>
          <div className="pb-1">
            <Badge variant="success">Step 2 of 2</Badge>
          </div>
          <CardTitle>Run a quick test payment</CardTitle>
          <CardDescription>
            Create a testnet payment link in seconds, see the exact customer checkout experience,
            and verify how forwarding works before taking real payments.
          </CardDescription>
        </CardHeader>
        <CardContent className="gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <AppLink to="newPayment" testMode buttonVariant="default">
              Pay yourself on testnet
              <ArrowRightIcon />
            </AppLink>
            <AppLink to="home" testMode={false} buttonVariant="outline">
              Go straight to live mode
            </AppLink>
          </div>
          <p className="border-t pt-4 text-sm text-pretty text-muted-foreground">
            Anyone can forward a payment to your address, with or without zkpay:{' '}
            <ExternalLink href={`https://${payHost}/x`}>see the forward tool</ExternalLink>.
          </p>
        </CardContent>
      </Card>
    </Page>
  );
}
