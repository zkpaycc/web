import { RowHead, TextTable } from '@zkpay/site';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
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
            <TableCell>Yes</TableCell>
            <TableCell>No</TableCell>
          </TableRow>
        ))}
      </TextTable>
      <p>
        The contracts have not been audited yet, which is why only test networks are open. And somebody who breaks into
        our servers could give out wrong details for new payments, so the SDK makes them on your own server and checks
        every answer. <a href="/security">Read more about security</a>.
      </p>
    </Section>
  );
}
