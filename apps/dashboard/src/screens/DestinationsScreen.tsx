import { Badge } from '@zkpay/ui/components/badge';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { HistoryIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import type { Destination, RetiredDestination } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { AskFirst } from '../components/AskFirst.tsx';
import { DoneNotice } from '../components/DoneNotice.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { checkActive } from '../destinations/check-destinations.ts';
import { EvmDestinations } from '../destinations/EvmDestinations.tsx';
import { NetworkDestination } from '../destinations/NetworkDestination.tsx';
import { RetiredNotice } from '../destinations/RetiredNotice.tsx';
import { isFamily } from '../families.ts';
import { useAction } from '../hooks/use-action.ts';
import { useLoad } from '../hooks/use-load.ts';
import { retireDestination } from '../owner-actions/actions.ts';
import { modeNetworks, networkName } from '../payments/registry.ts';
import { useLocation } from '../router.ts';

type LastStep =
  | { readonly saved: string }
  | { readonly retired: RetiredDestination };

export default function DestinationsScreen(): ReactElement {
  const { registry } = useConfig();
  const { testMode } = useLocation();
  const livemode = !testMode;
  const { destinations, isOwner, merchant, session } = useAccount();
  const [last, setLast] = useState<LastStep>();

  const networks = modeNetworks(registry, testMode);
  const evmNetworks = networks.filter((network) => network.family === 'eip155');
  const singleNetworks = networks.filter((network) => network.family !== 'eip155');
  const active = destinations.filter(
    (row) => row.status === 'active' && row.livemode === livemode,
  );
  const checks = useLoad(
    `${String(livemode)} ${active.map(({ id }) => id).join(' ')}`,
    () => checkActive(active, { merchant, session }),
  );

  const ownerSentence = isOwner
    ? 'A change needs a signature from your wallet and applies at once.'
    : 'Only the owner can change them.';

  return (
    <Page
      title={testMode ? 'Destinations, test mode' : 'Destinations'}
      intro={
        testMode
          ? `Where your test payments go, one address per testnet. Changes here never affect live payments. ${ownerSentence}`
          : `Where your live payments go, one address per network. Test destinations are managed separately in test mode. ${ownerSentence}`
      }
      action={
        <AppLink to="destinationHistory" buttonVariant="outline">
          <HistoryIcon />
          History
        </AppLink>
      }
    >
      <DoneNotice>{last !== undefined && 'saved' in last ? last.saved : undefined}</DoneNotice>
      {last !== undefined && 'retired' in last ? <RetiredNotice {...last.retired} /> : null}
      <Loaded loading={checks}>
        {(checked) => (
          <div className="flex flex-col gap-5">
            {evmNetworks.length > 0 ? (
              <EvmDestinations
                networks={evmNetworks}
                active={checked.filter(({ destination }) => destination.family === 'eip155')}
                livemode={livemode}
                onSaved={(saved) => {
                  setLast({ saved });
                }}
                onRetired={(retired) => {
                  setLast({ retired });
                }}
              />
            ) : null}
            {singleNetworks.map((network) => (
              <NetworkDestination
                key={network.caip2}
                network={network}
                active={checked.find(({ destination }) => destination.network === network.caip2)}
                onSaved={(saved) => {
                  setLast({ saved });
                }}
                onRetired={(retired) => {
                  setLast({ retired });
                }}
              />
            ))}
          </div>
        )}
      </Loaded>
      <PastDestinations
        livemode={livemode}
        onRetired={(retired) => {
          setLast({ retired });
        }}
      />
    </Page>
  );
}

const PAST: Readonly<Record<string, string>> = { replaced: 'Replaced', retired: 'Retired' };

function PastDestinations({
  livemode,
  onRetired,
}: {
  readonly livemode: boolean;
  readonly onRetired: (retired: RetiredDestination) => void;
}): ReactElement | null {
  const { registry } = useConfig();
  const { destinations, isOwner } = useAccount();
  const past = destinations.filter((row) => row.status !== 'active' && row.livemode === livemode);
  if (past.length === 0) return null;
  const columns = isOwner
    ? (['Network', 'Address', 'State', 'Since', 'Action'] as const)
    : (['Network', 'Address', 'State', 'Since'] as const);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">Previous destinations</h2>
        <p className="text-sm text-muted-foreground">
          Links you shared earlier still pay these addresses. If one of them is no longer safe,
          retire it, and anyone who opens such a link sees a warning.
        </p>
      </div>
      <Table
        caption="Replaced and retired addresses"
        columns={[...columns]}
        empty=""
        mobileCards={past.map((row) => (
          <Card key={row.id} size="sm" role="listitem">
            <CardContent className="gap-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{networkName(registry, row.network)}</span>
                <Badge>{PAST[row.status] ?? row.status}</Badge>
              </div>
              <Code long>{addressOf(row.destination)}</Code>
              <span className="text-muted-foreground">
                Since <Time at={row.updated_at} />
              </span>
              {isOwner && row.status === 'replaced' ? (
                <div className="border-t pt-2">
                  <RetirePastButton destination={row} onRetired={onRetired} />
                </div>
              ) : null}
            </CardContent>
          </Card>
        ))}
      >
        {past.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="font-medium">{networkName(registry, row.network)}</TableCell>
            <TableCell>
              <Code long>{addressOf(row.destination)}</Code>
            </TableCell>
            <TableCell>
              <Badge>{PAST[row.status] ?? row.status}</Badge>
            </TableCell>
            <TableCell className="text-muted-foreground">
              <Time at={row.updated_at} />
            </TableCell>
            {isOwner ? (
              <TableCell>
                {row.status === 'replaced' ? (
                  <RetirePastButton destination={row} onRetired={onRetired} />
                ) : null}
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </Table>
    </section>
  );
}

function RetirePastButton({
  destination,
  onRetired,
}: {
  readonly destination: Destination;
  readonly onRetired: (retired: RetiredDestination) => void;
}): ReactElement {
  const { registry } = useConfig();
  const { client, reload, signAsOwner } = useAccount();
  const retire = useAction(async () => {
    if (!isFamily(destination.family)) return;
    const signature = await signAsOwner(
      retireDestination({
        id: destination.id,
        family: destination.family,
        network: destination.network,
        networkName: networkName(registry, destination.network),
        livemode: destination.livemode,
        address: addressOf(destination.destination),
      }),
    );
    if (signature === undefined) return;
    onRetired(
      await client.post('/v2/destinations/{id}/retire', {
        path: { id: destination.id },
        body: signature,
      }),
    );
    await reload();
  });
  return (
    <div className="flex flex-col items-start gap-1">
      <AskFirst
        label="Retire"
        question="Retire this past address?"
        confirmLabel="Retire it"
        busy={retire.busy}
        onConfirm={retire.run}
      >
        <p>
          Anyone who opens an earlier link to this address sees a warning that you retired it. The
          link still pays this address, because the address is part of the link.
        </p>
      </AskFirst>
      <ErrorNotice message={retire.error} />
    </div>
  );
}
