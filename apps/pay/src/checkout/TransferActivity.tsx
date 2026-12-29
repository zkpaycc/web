import { formatLocalTime } from '@zkpay/i18n';
import type { Payment } from '@zkpay/sdk';
import { Badge } from '@zkpay/ui/components/badge';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { statusLook } from '@zkpay/ui/lib/payment-status';
import { Money } from '../components/Money.tsx';
import { TransactionLink, shortenAddress } from '../components/TransactionLink.tsx';
import { useLanguage } from '../language.tsx';
import { UNKNOWN_COIN, listedCoin } from '../money.ts';

type Transfer = Payment['transfers'][number];
type Settlement = Payment['settlements'][number];

export function transferKey(transfer: Pick<Transfer, 'tx_hash' | 'source'>): string {
  return `${transfer.tx_hash.toLowerCase()}:${transfer.source}`;
}

export function sortTransfersNewestFirst(transfers: readonly Transfer[]): Transfer[] {
  return transfers
    .filter(({ status }) => status !== 'dropped')
    .map((transfer, index) => ({ transfer, index, time: Date.parse(transfer.block_time) }))
    .sort((a, b) => {
      if (Number.isFinite(a.time) && Number.isFinite(b.time) && a.time !== b.time) {
        return b.time - a.time;
      }
      return b.index - a.index;
    })
    .map(({ transfer }) => transfer);
}

interface TransferActivityProps {
  readonly transfers: readonly Transfer[];
  readonly settlements?: readonly Settlement[];
  readonly newKeys?: ReadonlySet<string>;
}

export function TransferActivity({ transfers, settlements = [], newKeys }: TransferActivityProps) {
  const { locale, text } = useLanguage();
  const { arrivals: arrivalText, status: statusText } = text;
  const ordered = sortTransfersNewestFirst(transfers);
  if (ordered.length === 0) return null;

  const atomicSweeps = new Set(
    settlements
      .filter(({ kind }) => kind === 'swept')
      .map(({ tx_hash: hash }) => hash.toLowerCase()),
  );

  return (
    <ul role="list" className="divide-y">
      {ordered.map((transfer) => {
        const key = transferKey(transfer);
        const { asset, amount, block_time: time, from, match, network, status, tx_hash: hash } = transfer;
        const sender = from?.split(':').at(-1);
        const isStray = match === 'wrong_asset' || match === 'wrong_network';
        const isAtomicSwept = atomicSweeps.has(hash.toLowerCase());
        const isNew = newKeys?.has(key) === true;

        return (
          <li
            key={key}
            className="flex flex-col gap-1.5 py-3 text-sm first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2 font-medium">
                <Money amount={BigInt(amount)} coin={listedCoin(asset) ?? UNKNOWN_COIN} />
                {isNew ? <Badge variant="info">{arrivalText.newPill}</Badge> : null}
                {isStray ? (
                  <Badge variant={statusLook(match).variant}>{statusText.names[match]}</Badge>
                ) : status === 'detected' ? (
                  <Badge variant="info">{arrivalText.unconfirmed}</Badge>
                ) : isAtomicSwept ? (
                  <Badge variant="success">{arrivalText.sent}</Badge>
                ) : (
                  <Badge variant="default">{arrivalText.confirmed}</Badge>
                )}
              </div>
              <div className="text-muted-foreground">
                {sender === undefined ? (
                  arrivalText.senderUnknown
                ) : (
                  <>
                    {arrivalText.from} <CopyValue>{shortenAddress(sender)}</CopyValue>
                  </>
                )}
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-1 sm:text-end">
              <p className="text-muted-foreground tabular-nums">
                {status === 'confirmed' ? formatLocalTime(new Date(time), locale) : arrivalText.unconfirmed}
              </p>
              <p>
                <TransactionLink caip2={network} hash={hash} />
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
