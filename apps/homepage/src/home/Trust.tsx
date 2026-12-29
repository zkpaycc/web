import { RowHead } from '@zkpay/site';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@zkpay/ui/components/table';
import { CircleCheckIcon, CircleXIcon } from 'lucide-react';
import { DOCS_URL } from '../links.ts';
import { ArrowLink } from './ArrowLink.tsx';
import { SectionHead } from './SectionHead.tsx';

const PEOPLE = ['You', 'zkpay', 'Somebody who breaks into our servers', 'Anybody else'];

export function Trust() {
  return (
    <section className="py-14 sm:py-20 lg:py-28">
      <SectionHead title="You don't have to trust us.">
        Your wallet is part of the payment address. Apart from our 0.5% fee, the money can go nowhere else, no matter
        who starts the transfer.
      </SectionHead>
      <div className="mt-10 grid grid-cols-1 gap-5 lg:mt-14 lg:grid-cols-12 lg:gap-6">
        <div className="flex min-w-0 rounded-3xl border bg-card shadow-xs [--table-inset:--spacing(5)] sm:[--table-inset:--spacing(8)] lg:col-span-7">
          <Table label="Who can do what at your payment address" className="h-full">
            <TableHeader>
              <TableRow>
                {['Who', 'Can start the transfer', 'Can change where it goes'].map((column) => (
                  <TableHead key={column} className="h-14 whitespace-normal">
                    {column}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {PEOPLE.map((who) => (
                <TableRow key={who}>
                  <RowHead className="h-14 py-2 sm:h-16 sm:text-base">{who}</RowHead>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 font-medium">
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
            </TableBody>
          </Table>
        </div>
        <div className="flex flex-col gap-5 lg:col-span-5 lg:gap-6">
          <div className="flex flex-1 flex-col items-start rounded-3xl border bg-card p-6 shadow-xs sm:p-8">
            <h3 className="text-xl font-semibold tracking-tight">Your server checks ours</h3>
            <p className="mt-2 mb-3 text-pretty text-muted-foreground">
              Our SDK runs on your own server and makes sure that every new payment address pays your wallet. If we ever
              gave you a wrong one, it would refuse it. Without the SDK, you can make the same check yourself.
            </p>
            <ArrowLink href="/security" className="mt-auto">
              See how to check a payment
            </ArrowLink>
          </div>
          <div className="flex flex-1 flex-col items-start rounded-3xl border bg-card p-6 shadow-xs sm:p-8">
            <h3 className="text-xl font-semibold tracking-tight">You can collect without us</h3>
            <p className="mt-2 mb-3 text-pretty text-muted-foreground">
              If zkpay disappeared tomorrow, you could still collect your money. You need the payment id, and a wallet
              with a little of the network&apos;s own coin.
            </p>
            <ArrowLink href={`${DOCS_URL}/recovery`} className="mt-auto">
              Read the recovery guide
            </ArrowLink>
          </div>
        </div>
      </div>
    </section>
  );
}
