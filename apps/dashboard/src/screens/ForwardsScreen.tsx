import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { SelectField } from '@zkpay/ui/components/select-field';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { ArrowLeftRightIcon, ChevronDownIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf, shortAddress } from '../accounts.ts';
import type { Forward } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { DownloadButton } from '../components/DownloadButton.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Pager } from '../components/Pager.tsx';
import { Table } from '../components/Table.tsx';
import { Amount, Code, Time, TransactionLink } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { useLoad } from '../hooks/use-load.ts';
import { EXPORT_TIMEOUT_MS, exportRange } from '../payments/export-range.ts';
import { ForwardedBy, Network } from '../payments/parts.tsx';
import { openNetworks } from '../payments/registry.ts';
import { useLocation, useNavigate } from '../router.ts';

export default function ForwardsScreen(): ReactElement {
  const { client } = useAccount();
  const { registry } = useConfig();
  const { query, testMode } = useLocation();
  const navigate = useNavigate();
  const network = query.get('network') ?? '';
  const filters = { livemode: !testMode, network };
  const page = useLoad(query.toString(), (signal) =>
    client.get('/v2/forwards', {
      query: { ...filters, cursor: query.get('cursor') ?? undefined },
      signal,
    }),
  );
  return (
    <Page
      title="Forwards"
      intro="Every transaction that sent money to your address. One can carry the money of many payments."
      action={
        <DownloadButton
          label="Download the last 366 days (CSV)"
          fileName={`zkpay-forwards${testMode ? '-test' : ''}.csv`}
          load={() =>
            client.getFile('/v2/forwards', {
              query: { ...filters, ...exportRange(), format: 'csv' },
              timeoutMs: EXPORT_TIMEOUT_MS,
            })
          }
        />
      }
    >
      <Card size="sm" className="max-w-xs">
        <CardContent>
          <SelectField
            label="Network"
            value={network}
            options={[
              { value: '', label: 'All' },
              ...openNetworks(registry, testMode).map(({ caip2, name }) => ({
                value: caip2,
                label: name,
              })),
            ]}
            onValueChange={(next) => {
              navigate({ to: 'forwards', query: { network: next } });
            }}
          />
        </CardContent>
      </Card>
      <Loaded loading={page}>
        {({ data, next_cursor: next }) => (
          <>
            <Table
              caption="Forwards, the newest first"
              columns={[
                'Time',
                'Network',
                'Sent to',
                { label: 'You got', align: 'end' },
                { label: 'Fee', align: 'end' },
                { label: 'Before the fee', align: 'end' },
                'Payments',
                'Forwarded by',
                'Transaction',
              ]}
              empty="Nothing was forwarded yet."
              emptyHint="Once customer payments pass the automatic forward minimum, forwarded transactions appear here."
              emptyIcon={<ArrowLeftRightIcon />}
              mobileCards={data.map((forward) => (
                <ForwardCard
                  key={`${forward.tx_hash} ${forward.asset} ${forward.destination}`}
                  forward={forward}
                />
              ))}
            >
              {data.map((forward) => (
                <ForwardRow
                  key={`${forward.tx_hash} ${forward.asset} ${forward.destination}`}
                  forward={forward}
                />
              ))}
            </Table>
            <Pager to="forwards" next={next} />
          </>
        )}
      </Loaded>
    </Page>
  );
}

function PaymentsBreakdown({ forward }: { readonly forward: Forward }): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const { asset, payments } = forward;
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen((open) => !open);
        }}
      >
        <span>{payments.length === 1 ? '1 payment' : `${String(payments.length)} payments`}</span>
        <ChevronDownIcon className={isOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
      </Button>
      {isOpen ? (
        <ul role="list" className="flex flex-col gap-1.5 rounded-lg border bg-muted p-2.5 text-xs">
          {payments.map((payment) => (
            <li key={payment.id} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <AppLink to="payment" id={payment.id} standalone>
                <Code>{payment.ref}</Code>
              </AppLink>{' '}
              <Amount asset={asset} amount={payment.merchant_amount} />, fee{' '}
              <Amount asset={asset} amount={payment.fee_amount} />
              {payment.reference_id === null ? null : `, ${payment.reference_id}`}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ForwardRow({ forward }: { readonly forward: Forward }): ReactElement {
  const { network, asset } = forward;
  return (
    <TableRow>
      <TableCell className="text-muted-foreground">
        <Time at={forward.block_time} />
      </TableCell>
      <TableCell>
        <Network id={network} />
      </TableCell>
      <TableCell>
        <Code>{shortAddress(addressOf(forward.destination))}</Code>
      </TableCell>
      <TableCell className="text-end font-medium">
        <Amount asset={asset} amount={forward.net_amount} />
      </TableCell>
      <TableCell className="text-end text-muted-foreground">
        <Amount asset={asset} amount={forward.fee_amount} />
      </TableCell>
      <TableCell className="text-end text-muted-foreground">
        <Amount asset={asset} amount={forward.gross_amount} />
      </TableCell>
      <TableCell>
        <PaymentsBreakdown forward={forward} />
      </TableCell>
      <TableCell>
        <ForwardedBy network={network} wallet={forward.swept_by} />
      </TableCell>
      <TableCell>
        <TransactionLink network={network} hash={forward.tx_hash} />
      </TableCell>
    </TableRow>
  );
}

function ForwardCard({ forward }: { readonly forward: Forward }): ReactElement {
  const { network, asset } = forward;
  return (
    <Card size="sm" role="listitem">
      <CardContent className="gap-3 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <span className="text-base font-semibold">
              <Amount asset={asset} amount={forward.net_amount} />
            </span>
            <span className="text-muted-foreground">
              Before fee: <Amount asset={asset} amount={forward.gross_amount} /> (fee{' '}
              <Amount asset={asset} amount={forward.fee_amount} />)
            </span>
          </div>
          <Time at={forward.block_time} />
        </div>
        <div className="grid grid-cols-2 gap-2 border-t pt-2.5">
          <div>
            <span className="block text-muted-foreground">Network</span>
            <Network id={network} />
          </div>
          <div>
            <span className="block text-muted-foreground">Sent to</span>
            <Code>{shortAddress(addressOf(forward.destination))}</Code>
          </div>
          <div>
            <span className="block text-muted-foreground">Forwarded by</span>
            <ForwardedBy network={network} wallet={forward.swept_by} />
          </div>
          <div>
            <span className="block text-muted-foreground">Transaction</span>
            <TransactionLink network={network} hash={forward.tx_hash} />
          </div>
        </div>
        <div className="border-t pt-2">
          <PaymentsBreakdown forward={forward} />
        </div>
      </CardContent>
    </Card>
  );
}
