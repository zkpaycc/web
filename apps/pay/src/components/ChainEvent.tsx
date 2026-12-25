import { formatLocalTime } from '@zkpay/i18n';
import type { ReactNode } from 'react';
import { useLanguage } from '../language.tsx';
import { TransactionLink } from './TransactionLink.tsx';

interface ChainEventProps {
  readonly title: ReactNode;
  readonly details: ReactNode;
  readonly time: string | undefined;
  readonly caip2: string;
  readonly hash: string;
}

export function ChainEvent({ title, details, time, caip2, hash }: ChainEventProps) {
  const { locale, text } = useLanguage();
  return (
    <li className="flex flex-col gap-1 py-3 text-sm first:pt-0 last:pb-0 sm:flex-row sm:justify-between sm:gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="font-medium">{title}</div>
        <div className="text-muted-foreground">{details}</div>
      </div>
      <div className="flex shrink-0 flex-col gap-1 sm:text-end">
        <p className="text-muted-foreground">
          {time === undefined ? text.arrivals.unconfirmed : formatLocalTime(new Date(time), locale)}
        </p>
        <p>
          <TransactionLink caip2={caip2} hash={hash} />
        </p>
      </div>
    </li>
  );
}
