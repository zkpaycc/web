import { Button } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import type { DestinationChange } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Page } from '../components/Page.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { csvFile, saveFile } from '../download.ts';
import { familyName } from '../families.ts';

const ACTIONS: Readonly<Record<DestinationChange['action'], string>> = {
  add: 'Added',
  change: 'Changed',
  retire: 'Retired',
};

const COLUMNS = ['id', 'action', 'family', 'old', 'new', 'signed_by', 'applied_at'] as const;

export default function DestinationHistoryScreen(): ReactElement {
  const { changes } = useAccount();
  return (
    <Page
      title="Destination history"
      intro={<AppLink to="destinations">Back to Destinations</AppLink>}
      action={
        <Button
          onClick={() => {
            saveFile('zkpay-destination-history.csv', csvFile(COLUMNS, changes));
          }}
        >
          Download it (CSV)
        </Button>
      }
    >
      <Table
        caption="Changes of your addresses, the newest first"
        columns={['Time', 'What', 'Network', 'Old', 'New', 'Signed by']}
        empty="No changes yet."
      >
        {changes.map((change) => (
          <tr key={change.id}>
            <td>
              <Time at={change.applied_at} />
            </td>
            <td>{ACTIONS[change.action]}</td>
            <td>{familyName(change.family)}</td>
            <td>{change.old === null ? null : <Code>{addressOf(change.old)}</Code>}</td>
            <td>{change.new === null ? null : <Code>{addressOf(change.new)}</Code>}</td>
            <td>
              <Code>{addressOf(change.signed_by)}</Code>
            </td>
          </tr>
        ))}
      </Table>
    </Page>
  );
}
