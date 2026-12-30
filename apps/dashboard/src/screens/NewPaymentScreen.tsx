import type { Network } from '@zkpay/registry';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@zkpay/ui/components/empty';
import { AlertTriangleIcon, ArrowLeftIcon, FlaskConicalIcon, WalletIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { useConfig } from '../config.ts';
import { checkActive, type CheckedDestination } from '../destinations/check-destinations.ts';
import { familyName } from '../families.ts';
import { useLoad } from '../hooks/use-load.ts';
import type { SharedPayment } from '../links/create-link.ts';
import { LinkForm } from '../links/LinkForm.tsx';
import { LinkWarnings, ShareSheet } from '../links/ShareSheet.tsx';
import { describeAmount } from '../payments/amounts.ts';
import { findAsset, networkName, openNetworks } from '../payments/registry.ts';
import { useLocation } from '../router.ts';

export default function NewPaymentScreen(): ReactElement {
  const { registry } = useConfig();
  const { testMode } = useLocation();
  const [first, ...others] = openNetworks(registry, testMode);
  if (first === undefined) return <NoOpenNetwork />;
  return <NewPayment networks={[first, ...others]} />;
}

function NoOpenNetwork(): ReactElement {
  return (
    <Page
      title="New payment"
      breadcrumb={
        <AppLink
          to="payments"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" />
          <span>Back to Payments</span>
        </AppLink>
      }
    >
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <FlaskConicalIcon />
          </EmptyMedia>
          <EmptyTitle>Mainnet is coming soon</EmptyTitle>
          <EmptyDescription>
            No live network is open yet. Until then, create payments in test mode, with coins that
            are worth nothing.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <AppLink to="newPayment" testMode buttonVariant="default">
            Switch to test mode
          </AppLink>
        </EmptyContent>
      </Empty>
    </Page>
  );
}

function NewPayment({ networks }: { readonly networks: readonly Network[] }): ReactElement {
  const { destinations, merchant, session } = useAccount();
  const { testMode } = useLocation();
  const livemode = !testMode;
  const active = destinations.filter(
    (row) => row.status === 'active' && row.livemode === livemode,
  );
  const [shared, setShared] = useState<SharedPayment>();
  const checks = useLoad(
    `owner signatures ${String(livemode)} ${active.map(({ id }) => id).join(' ')}`,
    () => checkActive(active, { merchant, session }),
  );

  if (shared !== undefined) {
    return (
      <SharedLink
        {...shared}
        onCreateAnother={() => {
          setShared(undefined);
        }}
      />
    );
  }
  return (
    <Page
      title="New payment"
      intro="Your browser checks your address and creates the link itself."
      breadcrumb={
        <AppLink
          to="payments"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" />
          <span>Back to Payments</span>
        </AppLink>
      }
    >
      <Loaded loading={checks}>
        {(checked) => (
          <CheckedForm
            networks={networks}
            checked={checked}
            onCheckAgain={() => void checks.reload()}
            onShared={setShared}
          />
        )}
      </Loaded>
    </Page>
  );
}

interface CheckedFormProps {
  readonly networks: readonly Network[];
  readonly checked: readonly CheckedDestination[];
  readonly onCheckAgain: () => void;
  readonly onShared: (payment: SharedPayment) => void;
}

/** One address that nobody could confirm stops them all, because it says that something is wrong. */
function CheckedForm({
  networks,
  checked,
  onCheckAgain,
  onShared,
}: CheckedFormProps): ReactElement {
  const unconfirmed = checked.flatMap(({ destination, proof }) =>
    'reason' in proof ? [{ ...proof, id: destination.id, name: familyName(destination.family) }] : [],
  );
  if (unconfirmed.length > 0) {
    return (
      <div role="alert" className="flex max-w-2xl flex-col gap-3">
        {unconfirmed.map(({ id, name, reason }) => (
          <Alert key={id} variant="destructive">
            <AlertTriangleIcon />
            <AlertDescription>
              Your {name} address could not be confirmed, so no payment can be created. {reason}
            </AlertDescription>
          </Alert>
        ))}
        {unconfirmed.some(({ status }) => status === 'unchecked') ? (
          <div>
            <Button variant="outline" onClick={onCheckAgain}>
              Check again
            </Button>
          </div>
        ) : null}
      </div>
    );
  }
  const [first, ...others] = networks.filter(({ caip2 }) =>
    checked.some(({ destination }) => destination.network === caip2),
  );
  if (first === undefined) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <WalletIcon />
          </EmptyMedia>
          <EmptyTitle>No active address on an open network</EmptyTitle>
          <EmptyDescription>
            You have no active address on an open network.{' '}
            <AppLink to="destinations">Add one under Destinations</AppLink>.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return <LinkForm networks={[first, ...others]} wallets={checked} onShared={onShared} />;
}

interface SharedLinkProps extends SharedPayment {
  readonly onCreateAnother: () => void;
}

function SharedLink({ terms, warnings, onCreateAnother }: SharedLinkProps): ReactElement {
  const { registry } = useConfig();
  const { amount, asset, network, id } = terms;
  const asked =
    amount === undefined
      ? `any amount of ${findAsset(registry, asset)?.symbol ?? 'this token'}`
      : describeAmount(registry, asset, amount);
  return (
    <Page
      title="Share your payment link"
      intro={`It takes ${asked} on ${networkName(registry, network)}.`}
    >
      <div className="flex max-w-2xl flex-col gap-5">
        <LinkWarnings terms={terms} warnings={warnings} />
        <Card>
          <CardContent className="gap-5">
            <ShareSheet terms={terms} primaryCopy />
            <div className="flex flex-wrap items-center gap-2 border-t pt-4">
              <AppLink to="payment" id={id} buttonVariant="outline">
                See the payment
              </AppLink>
              <Button variant="ghost" onClick={onCreateAnother}>
                Create another payment
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </Page>
  );
}
