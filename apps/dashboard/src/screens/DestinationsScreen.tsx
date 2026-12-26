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
    <>
      <Page
        title="Destinations"
        intro={`The addresses that receive your money. ${
          isOwner
            ? 'A change needs a signature of your wallet and applies at once.'
            : 'Only the owner can change them.'
        }`}
        action={
          <AppLink to="destinationHistory" buttonVariant="secondary">
            History
          </AppLink>
        }
      >
        <DoneNotice>{last !== undefined && 'saved' in last ? last.saved : undefined}</DoneNotice>
        {last !== undefined && 'retired' in last ? <RetiredNotice {...last.retired} /> : null}
        <Loaded loading={checks}>
          {(checked) =>
            FAMILY_IDS.map((family) => (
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
            ))
          }
        </Loaded>
      </Page>
      <PastDestinations />
    </>
  );
}

const PAST: Readonly<Record<string, string>> = { replaced: 'Replaced', retired: 'Retired' };

function PastDestinations(): ReactElement | null {
  const past = useAccount().destinations.filter(({ status }) => status !== 'active');
  if (past.length === 0) return null;
  return (
    <section className="zk-card zk-stack">
      <h2>Not used for new links</h2>
      <p className="zk-field__hint">Links that were created with these addresses still pay them.</p>
      <Table caption="Replaced and retired addresses" columns={['Network', 'Address', 'State', 'Since']} empty="">
        {past.map(({ id, family, destination, status, updated_at: since }) => (
          <tr key={id}>
            <td>{familyName(family)}</td>
            <td>
              <Code>{addressOf(destination)}</Code>
            </td>
            <td>{PAST[status] ?? status}</td>
            <td>
              <Time at={since} />
            </td>
          </tr>
        ))}
      </Table>
    </section>
  );
}
