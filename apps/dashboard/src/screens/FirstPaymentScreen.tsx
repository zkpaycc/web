import { Link } from '@zkpay/ui';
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
      <div className="zk-row">
        <AppLink to="newLink" testMode buttonVariant="primary">
          Pay yourself on testnet
        </AppLink>
        <AppLink to="home" testMode={false} buttonVariant="secondary">
          Go straight to live mode
        </AppLink>
      </div>
      <p>
        Anyone can forward a payment to your address, with or without zkpay:{' '}
        <Link href={`https://${payHost}/x`} external>
          see the forward tool
        </Link>
        .
      </p>
    </Page>
  );
}
