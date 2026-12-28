import { computeEip155Fee } from '@zkpay/sdk/evm/sweep';
import { Heading, RowHead, TextTable } from '@zkpay/site';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { splitUsdc } from './amounts.ts';
import { DOCS_URL, EXPLORER_URL } from './links.ts';

const EXAMPLES = [10_000_000n, 100_000_000n, 1_000_000_000n, 10_000_000_000n];
const UNEVEN_AMOUNT = 201n;

export function FeesOpening() {
  return (
    <>
      <h1>Fees</h1>
      <p>0.5% of each payment, and nothing else. There is no monthly fee and no setup fee.</p>
    </>
  );
}

const HIGHLIGHTS = [
  { figure: '0.5%', label: 'Flat fee taken by the contract' },
  { figure: '$0', label: 'Monthly, setup or account fee' },
  { figure: '0 gas', label: 'Our bot pays the forward network fee' },
] as const;

export function Fees() {
  const rounded = computeEip155Fee(UNEVEN_AMOUNT);
  return (
    <>
      <div className="not-prose mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {HIGHLIGHTS.map(({ figure, label }) => (
          <div key={figure} className="rounded-xl border bg-card p-4 shadow-xs">
            <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">{figure}</p>
            <p className="mt-1 text-sm text-pretty text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <TextTable label="Fees by amount" columns={['Your customer pays, in USDC', 'Fee', 'You get']} hasFigures>
        {EXAMPLES.map(splitUsdc).map(({ paid, fee, received }) => (
          <TableRow key={paid}>
            <RowHead>{paid}</RowHead>
            <TableCell>{fee}</TableCell>
            <TableCell>{received}</TableCell>
          </TableRow>
        ))}
      </TextTable>

      <Heading title="Who pays what" />
      <ul>
        <li>The 0.5% comes out of the payment. The contract sends it to zkpay in the same transaction that pays you.</li>
        <li>Our bot pays the network fee of that transaction, so your wallet needs no coins for it.</li>
        <li>
          Your customer pays the network fee of their own transfer, as with any transfer. An exchange may add a fee for
          the withdrawal.
        </li>
        <li>
          On Solana, whoever sends the first USDC or USDT to an address also opens an account for that coin there, which
          costs about 0.00075 SOL. If an exchange can&apos;t do that, the withdrawal fails and your customer keeps the
          money.
        </li>
      </ul>

      <Heading title="When you forward the money yourself" />
      <p>
        You can start the transfer in <a href={EXPLORER_URL}>the explorer</a> or from{' '}
        <a href={`${DOCS_URL}/recovery`}>the command line</a>, for example when an amount is below{' '}
        <a href="/networks">what our bot waits for</a>. Then you pay the network fee. The 0.5% stays the same, because
        it is part of the contract.
      </p>

      <Heading title="How the fee is rounded" />
      <p>
        Up, to the smallest unit of the coin. 0.5% of {String(UNEVEN_AMOUNT)} units is {Number(UNEVEN_AMOUNT) / 200}, so
        the fee is {String(rounded.fee)} units and you get {String(rounded.merchant)}.
      </p>

      <Heading title="When there is no fee" />
      <p>
        If the contract can&apos;t pay you, for example because a coin has been paused by the company behind it, it
        takes no fee either. The money stays at its payment address and can be forwarded later.
      </p>
    </>
  );
}
