import { Fact } from '@zkpay/ui/components/fact-list';
import { TransactionLink } from './TransactionLink.tsx';

interface TransactionsProps {
  readonly name: string;
  readonly transactions: readonly { readonly network: string; readonly tx_hash: string }[];
}

export function Transactions({ name, transactions }: TransactionsProps) {
  const networks = new Map(transactions.map(({ network, tx_hash: hash }) => [hash, network]));
  if (networks.size === 0) return null;
  return (
    <Fact name={name}>
      <span className="flex flex-wrap gap-x-4 gap-y-1">
        {[...networks].map(([hash, network]) => (
          <TransactionLink key={hash} caip2={network} hash={hash} />
        ))}
      </span>
    </Fact>
  );
}
