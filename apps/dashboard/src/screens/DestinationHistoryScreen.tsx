import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { ArrowLeftIcon, DownloadIcon, HistoryIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import type { DestinationChange } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Page } from '../components/Page.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { csvFile, saveFile } from '../download.ts';
import { networkName } from '../payments/registry.ts';
import { useLocation } from '../router.ts';

const ACTIONS: Readonly<Record<DestinationChange['action'], string>> = {
  add: 'Added',
  change: 'Changed',
  retire: 'Retired',
};

const COLUMNS = [
  'id',
  'action',
  'family',
  'network',
  'livemode',
  'old',
  'new',
  'signed_by',
  'applied_at',
] as const;

export default function DestinationHistoryScreen(): ReactElement {
  const { registry } = useConfig();
  const { testMode } = useLocation();
  const { changes } = useAccount();
  const visible = changes.filter((change) => change.livemode === !testMode);
  return (
    <Page
      title={testMode ? 'Destination history, test mode' : 'Destination history'}
      intro={
        testMode
          ? 'Every test address that the owner added, changed or retired.'
          : 'Every live address that the owner added, changed or retired.'
      }
      breadcrumb={
        <AppLink
          to="destinations"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" />
          <span>Back to Destinations</span>
        </AppLink>
      }
      action={
        <Button
          variant="outline"
          onClick={() => {
            saveFile(
              'zkpay-destination-history.csv',
              csvFile(
                COLUMNS,
                visible.map((row) => ({ ...row, livemode: String(row.livemode) })),
              ),
            );
          }}
        >
          <DownloadIcon />
          Download it (CSV)
        </Button>
      }
    >
      <Table
        caption="Changes of your addresses, the newest first"
        columns={['Time', 'What', 'Network', 'Old', 'New', 'Signed by']}
        empty="No changes yet."
        emptyIcon={<HistoryIcon />}
        mobileCards={visible.map((change) => (
          <Card key={change.id} size="sm" role="listitem">
            <CardContent className="gap-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge>{ACTIONS[change.action]}</Badge>
                  <span className="font-medium">{networkName(registry, change.network)}</span>
                </div>
                <span className="text-muted-foreground">
                  <Time at={change.applied_at} />
                </span>
              </div>
              {change.old === null ? null : (
                <div>
                  <span className="block text-muted-foreground">Old</span>
                  <Code long>{addressOf(change.old)}</Code>
                </div>
              )}
              {change.new === null ? null : (
                <div>
                  <span className="block text-muted-foreground">New</span>
                  <Code long>{addressOf(change.new)}</Code>
                </div>
              )}
              <div className="border-t pt-2">
                <span className="block text-muted-foreground">Signed by</span>
                <Code long>{addressOf(change.signed_by)}</Code>
              </div>
            </CardContent>
          </Card>
        ))}
      >
        {visible.map((change) => (
          <TableRow key={change.id}>
            <TableCell className="text-muted-foreground">
              <Time at={change.applied_at} />
            </TableCell>
            <TableCell>
              <Badge>{ACTIONS[change.action]}</Badge>
            </TableCell>
            <TableCell>{networkName(registry, change.network)}</TableCell>
            <TableCell>
              {change.old === null ? (
                <span className="text-muted-foreground">-</span>
              ) : (
                <Code long>{addressOf(change.old)}</Code>
              )}
            </TableCell>
            <TableCell>
              {change.new === null ? (
                <span className="text-muted-foreground">-</span>
              ) : (
                <Code long>{addressOf(change.new)}</Code>
              )}
            </TableCell>
            <TableCell>
              <Code long>{addressOf(change.signed_by)}</Code>
            </TableCell>
          </TableRow>
        ))}
      </Table>
    </Page>
  );
}
