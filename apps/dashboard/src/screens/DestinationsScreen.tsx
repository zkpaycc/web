import { Badge } from '@zkpay/ui/components/badge';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { HistoryIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import type { RetiredDestination } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { DoneNotice } from '../components/DoneNotice.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { checkActive } from '../destinations/check-destinations.ts';
import { FamilyDestinations } from '../destinations/FamilyDestinations.tsx';
import { RetiredNotice } from '../destinations/RetiredNotice.tsx';
import { FAMILY_IDS, familyName } from '../families.ts';
import { useLoad } from '../hooks/use-load.ts';

type LastStep =
  | { readonly saved: string }
  | { readonly retired: RetiredDestination };

export default function DestinationsScreen(): ReactElement {
  const { destinations, isOwner, merchant, session } = useAccount();
  const [last, setLast] = useState<LastStep>();
  const active = destinations.filter(({ status }) => status === 'active');
  const checks = useLoad(active.map(({ id }) => id).join(' '), () =>
    checkActive(active, { merchant, session }),
  );
  return (
    <Page
      title="Destinations"
      intro={`The addresses that receive your money. ${
        isOwner
          ? 'A change needs a signature of your wallet and applies at once.'
          : 'Only the owner can change them.'
      }`}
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
            {FAMILY_IDS.map((family) => (
              <FamilyDestinations
                key={family}
                family={family}
                active={checked.filter(({ destination }) => destination.family === family)}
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
      <PastDestinations />
    </Page>
  );
}

const PAST: Readonly<Record<string, string>> = { replaced: 'Replaced', retired: 'Retired' };

function PastDestinations(): ReactElement | null {
  const past = useAccount().destinations.filter(({ status }) => status !== 'active');
  if (past.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">Not used for new links</h2>
        <p className="text-sm text-muted-foreground">
          Links that were created with these addresses still pay them.
        </p>
      </div>
      <Table
        caption="Replaced and retired addresses"
        columns={['Network', 'Address', 'State', 'Since']}
        empty=""
        mobileCards={past.map(({ id, family, destination, status, updated_at: since }) => (
          <Card key={id} size="sm" role="listitem">
            <CardContent className="gap-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{familyName(family)}</span>
                <Badge>{PAST[status] ?? status}</Badge>
              </div>
              <Code long>{addressOf(destination)}</Code>
              <span className="text-muted-foreground">
                Since <Time at={since} />
              </span>
            </CardContent>
          </Card>
        ))}
      >
        {past.map(({ id, family, destination, status, updated_at: since }) => (
          <TableRow key={id}>
            <TableCell className="font-medium">{familyName(family)}</TableCell>
            <TableCell>
              <Code long>{addressOf(destination)}</Code>
            </TableCell>
            <TableCell>
              <Badge>{PAST[status] ?? status}</Badge>
            </TableCell>
            <TableCell className="text-muted-foreground">
              <Time at={since} />
            </TableCell>
          </TableRow>
        ))}
      </Table>
    </section>
  );
}
