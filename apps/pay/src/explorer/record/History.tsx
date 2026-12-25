import type { Payment } from '@zkpay/sdk';
import { Badge } from '@zkpay/ui/components/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Spinner } from '@zkpay/ui/components/spinner';
import { useSpoken } from '@zkpay/ui/components/ui-provider';
import { useId, type ReactNode } from 'react';
import { ChainEvent } from '../../components/ChainEvent.tsx';
import { Money } from '../../components/Money.tsx';
import { TransferEvent, type Transfer } from '../../components/TransferEvent.tsx';
import { useText } from '../../language.tsx';
import { UNKNOWN_COIN, listedCoin } from '../../money.ts';
import { HistoryChoice } from '../HistoryChoice.tsx';
import type { FasterHistory, ZkpayHistory } from '../zkpay-history.ts';

type Settlement = Payment['settlements'][number];

function ForwardEvent({ settlement }: { readonly settlement: Settlement }) {
  const { record: text } = useText();
  const { asset, block_time: time, fee_amount: fee, kind, merchant_amount: amount, network, tx_hash: hash } = settlement;
  const coin = listedCoin(asset) ?? UNKNOWN_COIN;
  const isDeferred = kind === 'deferred';
  return (
    <ChainEvent
      title={
        <span className="flex flex-wrap items-center gap-2">
          <Money amount={BigInt(amount)} coin={coin} />
          <Badge variant={isDeferred ? 'warning' : 'success'}>{isDeferred ? text.notForwarded : text.forwarded}</Badge>
        </span>
      }
      details={
        isDeferred ? null : (
          <>
            {text.fee}: <Money amount={BigInt(fee)} coin={coin} />
          </>
        )
      }
      time={time}
      caip2={network}
      hash={hash}
    />
  );
}

/** A token can call itself anything, so one that the registry doesn't list only shows its address. */
function UnknownTokenEvent({ transfer }: { readonly transfer: Transfer }) {
  const { coins: text } = useText();
  const { asset, amount, block_time: time, network, status, tx_hash: hash } = transfer;
  return (
    <ChainEvent
      title={<Money amount={BigInt(amount)} coin={UNKNOWN_COIN} />}
      details={
        <>
          {text.unknownToken} <CopyValue className="break-all">{asset.split(':').at(-1)}</CopyValue>
        </>
      }
      time={status === 'confirmed' ? time : undefined}
      caip2={network}
      hash={hash}
    />
  );
}

interface EventsProps<Event extends { readonly tx_hash: string }> {
  readonly heading: string;
  readonly events: readonly Event[];
  readonly show: (event: Event) => ReactNode;
}

function Events<Event extends { readonly tx_hash: string }>({ heading, events, show }: EventsProps<Event>) {
  const id = useId();
  if (events.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 border-t pt-4">
      <h3 id={id} className="text-sm font-medium text-muted-foreground">
        {heading}
      </h3>
      <ul className="divide-y">{events.map(show)}</ul>
    </section>
  );
}

const keyOf = ({ tx_hash: hash }: { readonly tx_hash: string }, index: number): string => `${hash} ${String(index)}`;

interface RecordedEvents {
  readonly known: readonly Transfer[];
  readonly unknown: readonly Transfer[];
  readonly settlements: readonly Settlement[];
}

function eventsOf({ transfers, settlements }: Payment): RecordedEvents | undefined {
  const arrived = transfers.filter(({ status }) => status !== 'dropped');
  if (arrived.length === 0 && settlements.length === 0) return undefined;
  return {
    known: arrived.filter(({ match }) => match !== 'unknown_asset'),
    unknown: arrived.filter(({ match }) => match === 'unknown_asset'),
    settlements,
  };
}

function RecordedHistory({ events: { known, unknown, settlements } }: { readonly events: RecordedEvents }) {
  const { record: text } = useText();
  return (
    <>
      <Events
        heading={text.transfers}
        events={known}
        show={(transfer) => <TransferEvent key={keyOf(transfer, known.indexOf(transfer))} transfer={transfer} />}
      />
      <Events
        heading={text.forwards}
        events={settlements}
        show={(settlement) => <ForwardEvent key={keyOf(settlement, settlements.indexOf(settlement))} settlement={settlement} />}
      />
      <div data-testid="explorer-record-unknown-tokens" data-source="api" className="contents">
        <Events
          heading={text.unknownTokens}
          events={unknown}
          show={(transfer) => <UnknownTokenEvent key={keyOf(transfer, unknown.indexOf(transfer))} transfer={transfer} />}
        />
      </div>
    </>
  );
}

function HistoryAnswer({ history }: { readonly history: ZkpayHistory }) {
  const { record: text } = useText();
  const events = history.kind === 'payment' ? eventsOf(history.payment) : undefined;
  const withoutEvents = {
    loading: text.historyLoading,
    not_registered: text.historyUnknown,
    failed: text.historyUnreachable,
    payment: text.historyEmpty,
  }[history.kind];
  useSpoken(events === undefined ? withoutEvents : text.transfers);

  if (events !== undefined) return <RecordedHistory events={events} />;
  return (
    <p className="flex items-center gap-2 text-muted-foreground">
      {history.kind === 'loading' ? <Spinner /> : null} {withoutEvents}
    </p>
  );
}

interface HistoryProps {
  readonly choice: FasterHistory;
  readonly history: ZkpayHistory | undefined;
}

export function History({ choice, history }: HistoryProps) {
  const { record: text } = useText();
  return (
    <Card data-testid="explorer-record-history" data-source="local">
      <CardHeader>
        <CardTitle>{text.history}</CardTitle>
      </CardHeader>
      <CardContent>
        <HistoryChoice history={choice} />
        {history === undefined ? null : (
          <div
            data-testid="explorer-record-api-history"
            data-source="api"
            className="flex flex-col gap-4 text-sm text-pretty"
          >
            <HistoryAnswer history={history} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
