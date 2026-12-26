import type { Network } from '@zkpay/registry';
import { Banner, Button } from '@zkpay/ui';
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

export default function NewLinkScreen(): ReactElement {
  const { registry } = useConfig();
  const { testMode } = useLocation();
  const [first, ...others] = openNetworks(registry, testMode);
  if (first === undefined) return <NoOpenNetwork />;
  return <NewLink networks={[first, ...others]} />;
}

function NoOpenNetwork(): ReactElement {
  return (
    <Page title="Create a payment link">
      <p>
        No live network is open yet. They open after the contract audits. Until then, you can create
        links in test mode, with coins that are worth nothing.
      </p>
      <div>
        <AppLink to="newLink" testMode buttonVariant="primary">
          Switch to test mode
        </AppLink>
      </div>
    </Page>
  );
}

function NewLink({ networks }: { readonly networks: readonly Network[] }): ReactElement {
  const { destinations, merchant, session } = useAccount();
  const [shared, setShared] = useState<SharedPayment>();
  const checks = useLoad('owner signatures', () => checkActive(destinations, { merchant, session }));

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
    <Page title="Create a payment link">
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

/** One address that nobody could confirm is enough to stop: it says that something is wrong. */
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
      <div role="alert" className="zk-stack zk-stack--sm">
        {unconfirmed.map(({ id, name, reason }) => (
          <Banner key={id} tone="danger" icon="alert">
            Your {name} address could not be confirmed, so no link can be created. {reason}
          </Banner>
        ))}
        {unconfirmed.some(({ status }) => status === 'unchecked') ? (
          <div>
            <Button onClick={onCheckAgain}>Check again</Button>
          </div>
        ) : null}
      </div>
    );
  }
  const [first, ...others] = networks.filter(({ family }) =>
    checked.some(({ destination }) => destination.family === family),
  );
  if (first === undefined) {
    return (
      <p>
        You have no active address on an open network.{' '}
        <AppLink to="destinations">Add one under Destinations</AppLink>
      </p>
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
    <Page title="Share your payment link" intro={`It takes ${asked} on ${networkName(registry, network)}.`}>
      <LinkWarnings terms={terms} warnings={warnings} />
      <ShareSheet terms={terms} />
      <div className="zk-row">
        <AppLink to="payment" id={id} buttonVariant="secondary">
          See the payment
        </AppLink>
        <Button variant="quiet" onClick={onCreateAnother}>
          Create another link
        </Button>
      </div>
    </Page>
  );
}
