import { RowHead, TextTable } from '@zkpay/site';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { DOCS_URL } from '../links.ts';
import { Section } from './Section.tsx';
import { Topic } from './Topic.tsx';

const PEOPLE = ['You', 'zkpay', 'Somebody who breaks into our servers', 'Anyone else'];

export function Control() {
  return (
    <Section
      title="Anyone can start the transfer. Nobody can change where it goes."
      lead="Your wallet is part of the payment address. A different wallet would give a different address."
    >
      <TextTable label="Who can do what" columns={['Who', 'Can start the transfer', 'Can change where it goes']}>
        {PEOPLE.map((who) => (
          <TableRow key={who} className="sm:text-base">
            <RowHead className="sm:text-base">{who}</RowHead>
            <TableCell>Yes</TableCell>
            <TableCell className="font-semibold">No</TableCell>
          </TableRow>
        ))}
      </TextTable>
      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <Topic
          title="You don't need us to collect it"
          link={{ href: `${DOCS_URL}/recovery`, title: 'See how to collect it yourself' }}
        >
          Keep your payment ids. With one of them and a wallet that can pay the network fee, anyone can have the
          contract pay you, even if every server of zkpay is gone.
        </Topic>
        <Topic
          title="You don't need to trust our servers"
          link={{ href: '/security', title: 'Read more about security' }}
        >
          Somebody who breaks into them could give out wrong details for new payments. So the SDK creates each payment
          on your own server and checks every answer.
        </Topic>
      </div>
    </Section>
  );
}
