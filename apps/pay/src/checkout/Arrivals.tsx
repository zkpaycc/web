import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { TransferEvent, type Transfer } from '../components/TransferEvent.tsx';
import { useText } from '../language.tsx';

export function Arrivals({ transfers }: { readonly transfers: readonly Transfer[] }) {
  const { arrivals: text } = useText();
  const arrived = transfers.filter(({ status }) => status !== 'dropped');
  if (arrived.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.heading}</CardTitle>
        <CardDescription>{text.keepsWorking}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {arrived.map((transfer, index) => (
            <TransferEvent key={`${transfer.tx_hash} ${String(index)}`} transfer={transfer} />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
