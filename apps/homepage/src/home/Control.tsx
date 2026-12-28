import { RowHead, TextTable } from '@zkpay/site';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { CircleCheckIcon, CircleXIcon, ShieldAlertIcon } from 'lucide-react';
import { Section } from './Section.tsx';

const PEOPLE = ['You', 'zkpay', 'Somebody who breaks into our servers', 'Anyone else'];

export function Control() {
  return (
    <Section
      title="Anyone can start the transfer. Nobody can change where it goes."
      lead="Your wallet is part of the payment address. A different wallet would give a different address."
    >
      <TextTable label="Who can do what" columns={['Who', 'Can start the transfer', 'Can change where it goes']}>
        {PEOPLE.map((who) => (
          <TableRow key={who}>
            <RowHead>{who}</RowHead>
            <TableCell>
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <CircleCheckIcon aria-hidden="true" className="size-4 shrink-0 text-success" />
                Yes
              </span>
            </TableCell>
            <TableCell>
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <CircleXIcon aria-hidden="true" className="size-4 shrink-0" />
                No
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TextTable>
      <div className="mt-6 flex items-start gap-3 rounded-xl border bg-card p-4 text-sm shadow-xs">
        <ShieldAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
        <p className="m-0 text-pretty text-muted-foreground">
          The contracts have not been audited yet, which is why only test networks are open. And somebody who breaks into
          our servers could give out wrong details for new payments, so the SDK makes them on your own server and checks
          every answer. <a href="/security">Read more about security</a>.
        </p>
      </div>
    </Section>
  );
}
