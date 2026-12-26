import type { Payment } from '@zkpay/sdk';
import { Badge } from '@zkpay/ui/components/badge';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { statusLook } from '@zkpay/ui/lib/payment-status';
import { useText } from '../language.tsx';
import { UNKNOWN_COIN, listedCoin } from '../money.ts';
import { ChainEvent } from './ChainEvent.tsx';
import { Money } from './Money.tsx';
import { shortenAddress } from './TransactionLink.tsx';

export type Transfer = Payment['transfers'][number];

export function TransferEvent({ transfer }: { readonly transfer: Transfer }) {
  const { arrivals: text, status: statusText } = useText();
  const { asset, amount, block_time: time, from, match, network, status, tx_hash: hash } = transfer;
  const sender = from?.split(':').at(-1);
  const isStray = match === 'wrong_asset' || match === 'wrong_network';
  return (
    <ChainEvent
      title={
        <span className="flex flex-wrap items-center gap-2">
          <Money amount={BigInt(amount)} coin={listedCoin(asset) ?? UNKNOWN_COIN} />
          {isStray ? <Badge variant={statusLook(match).variant}>{statusText.names[match]}</Badge> : null}
        </span>
      }
      details={
        sender === undefined ? (
          text.senderUnknown
        ) : (
          <>
            {text.from} <CopyValue>{shortenAddress(sender)}</CopyValue>
          </>
        )
      }
      time={status === 'confirmed' ? time : undefined}
      caip2={network}
      hash={hash}
    />
  );
}
