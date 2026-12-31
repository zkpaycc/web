import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { CircleCheckIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { addressOf, shortAddress } from '../accounts.ts';
import type { RetiredDestination } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { kindLabel } from '../payments/wording.ts';

export function RetiredNotice({
  destination,
  channel_payments: { total, data },
}: RetiredDestination): ReactElement {
  return (
    <div role="status" className="flex flex-col gap-4">
      <Alert variant="success">
        <CircleCheckIcon />
        <AlertDescription>
          <p>
            <Code>{shortAddress(addressOf(destination))}</Code> is retired. No new link can use it.
          </p>
        </AlertDescription>
      </Alert>
      {total === 0 ? null : (
        <Card>
          <CardHeader>
            <CardTitle>Channels that still pay it</CardTitle>
            <CardDescription>
              {total === 1 ? 'One payment channel' : `${String(total)} payment channels`} can still
              receive payments. Send your customers new links, and print new stickers.
              {total > data.length ? ` These are the newest ${String(data.length)}.` : ''}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <Table
              framed={false}
              caption="Payment channels to the retired address"
              columns={['Ref', 'Kind', 'Your reference', 'Created']}
              empty=""
              mobileCards={data.map((payment) => (
                <div key={payment.id} role="listitem" className="flex flex-col gap-1.5 border-t px-4 py-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <AppLink to="payment" id={payment.id} standalone>
                      <Code>{payment.ref}</Code>
                    </AppLink>
                    <span className="text-xs text-muted-foreground">{kindLabel(payment.kind)}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{payment.reference_id ?? 'No reference'}</span>
                    <Time at={payment.created_at} />
                  </div>
                </div>
              ))}
            >
              {data.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell>
                    <AppLink to="payment" id={payment.id} standalone>
                      <Code>{payment.ref}</Code>
                    </AppLink>
                  </TableCell>
                  <TableCell>{kindLabel(payment.kind)}</TableCell>
                  <TableCell>{payment.reference_id ?? <span className="text-muted-foreground">-</span>}</TableCell>
                  <TableCell>
                    <Time at={payment.created_at} />
                  </TableCell>
                </TableRow>
              ))}
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
