import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { ExternalLink } from '@zkpay/ui/components/link';
import { ArrowRightIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import { AppLink } from '../components/AppLink.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Page } from '../components/Page.tsx';
import { useConfig } from '../config.ts';
import { useAction } from '../hooks/use-action.ts';
import { mintPayment, saveLink } from '../links/create-link.ts';
import { assetsOn, openNetworks } from '../payments/registry.ts';
import { hrefOf, openHref } from '../router.ts';

export function FirstPaymentScreen(): ReactElement {
  const { client, destinations } = useAccount();
  const { payHost, registry } = useConfig();

  const activeTestnets = openNetworks(registry, true).filter(({ caip2 }) =>
    destinations.some((dest) => dest.status === 'active' && !dest.livemode && dest.network === caip2),
  );
  const demoNetwork =
    activeTestnets.find(({ name }) => name === 'Base Sepolia') ??
    activeTestnets.find(({ family }) => family === 'solana') ??
    activeTestnets.find(({ family }) => family === 'sui') ??
    activeTestnets[0];
  const demoAsset =
    demoNetwork === undefined
      ? undefined
      : (assetsOn(registry, demoNetwork.caip2).find((asset) => asset.symbol === 'USDC') ??
          assetsOn(registry, demoNetwork.caip2)[0]);
  const demoDestination =
    demoNetwork === undefined
      ? undefined
      : destinations.find(
          (dest) =>
            dest.status === 'active' && !dest.livemode && dest.network === demoNetwork.caip2,
        );

  const createDemo = useAction(async () => {
    if (demoNetwork === undefined || demoAsset === undefined || demoDestination === undefined) {
      throw new Error('No testnet matches your active destination yet.');
    }
    const amountUnits = 10n * 10n ** BigInt(demoAsset.decimals);
    const request = {
      kind: 'single' as const,
      network: demoNetwork.caip2,
      asset: demoAsset.id,
      amount: amountUnits,
      destination: addressOf(demoDestination.destination),
      referenceId: 'first-test-payment',
    };
    const minted = await mintPayment(request, registry);
    const created = await saveLink({ client, destinations, registry }, request, minted);
    openHref(hrefOf({ to: 'payment', id: created.terms.id }, true));
  });

  const payScheme =
    payHost.startsWith('localhost') || payHost.startsWith('127.0.0.1') ? 'http' : 'https';

  return (
    <Page
      title="Try it in test mode"
      intro="Your test addresses are saved. Create a test payment and see what your customer sees."
    >
      <Card className="max-w-2xl">
        <CardHeader>
          <div className="pb-1">
            <Badge variant="success">Step 2 of 2</Badge>
          </div>
          <CardTitle>Your first test payment</CardTitle>
          <CardDescription>
            {demoNetwork !== undefined && demoAsset !== undefined
              ? `Creates a 10.00 ${demoAsset.symbol} payment on ${demoNetwork.name} to your test address.`
              : 'It runs on a testnet, so no real money moves.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="gap-5">
          <div className="flex flex-wrap items-center gap-3">
            {demoNetwork !== undefined && demoAsset !== undefined && demoDestination !== undefined ? (
              <Button
                busy={createDemo.busy}
                onClick={() => {
                  createDemo.run();
                }}
              >
                Create 10.00 {demoAsset.symbol} test payment
                <ArrowRightIcon />
              </Button>
            ) : (
              <AppLink to="newPayment" testMode buttonVariant="default">
                Create a test payment
                <ArrowRightIcon />
              </AppLink>
            )}
            <AppLink to="home" testMode buttonVariant="outline">
              Go to test dashboard
            </AppLink>
            <AppLink to="destinations" testMode={false} buttonVariant="ghost">
              Set up live destinations
            </AppLink>
          </div>
          <ErrorNotice message={createDemo.error} />
          <p className="border-t pt-4 text-sm text-pretty text-muted-foreground">
            Anyone can forward a payment to your address, with or without zkpay:{' '}
            <ExternalLink href={`${payScheme}://${payHost}/x`}>see the forward tool</ExternalLink>.
          </p>
        </CardContent>
      </Card>
    </Page>
  );
}
