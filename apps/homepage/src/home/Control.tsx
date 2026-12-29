import { RowHead, TextTable } from '@zkpay/site';
import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { DOCS_URL } from '../links.ts';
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
          <TableRow key={who} className="sm:text-base">
            <RowHead className="sm:text-base">{who}</RowHead>
            <TableCell>Yes</TableCell>
            <TableCell className="font-semibold">No</TableCell>
          </TableRow>
        ))}
      </TextTable>
      <div className="grid grid-cols-1 gap-10 text-pretty text-muted-foreground md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h3 className="text-xl font-semibold tracking-tight text-foreground">You don&apos;t need us to collect it</h3>
          <p>
            Keep your payment ids. With one of them and a wallet that can pay the network fee, anyone can have the
            contract pay you, even if every server of zkpay is gone.
          </p>
          <p>
            <a className={STANDALONE_LINK_CLASSES} href={`${DOCS_URL}/recovery`}>
              See how to collect it yourself
            </a>
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="text-xl font-semibold tracking-tight text-foreground">You don&apos;t need to trust our servers</h3>
          <p>
            Somebody who breaks into them could give out wrong details for new payments. So the SDK creates each payment
            on your own server and checks every answer.
          </p>
          <p>
            <a className={STANDALONE_LINK_CLASSES} href="/security">
              Read more about security
            </a>
          </p>
        </div>
      </div>
    </Section>
  );
}
