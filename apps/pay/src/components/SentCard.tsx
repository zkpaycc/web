import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { AlertTriangleIcon, SendIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { ProgressSteps } from '../checkout/ProgressSteps.tsx';
import type { SentTxState } from '../checkout/sent-tx.ts';
import { formatStopwatch } from '../checkout/confirmation-time.ts';
import { useText } from '../language.tsx';
import { StatusCard } from './StatusCard.tsx';
import { TransactionLink } from './TransactionLink.tsx';

interface SentCardProps {
  readonly heading: string;
  readonly next: string;
  readonly caip2: string;
  readonly networkName?: string | undefined;
  readonly hash: string | undefined;
  readonly txState?: SentTxState | undefined;
  readonly header?: ReactNode;
  readonly grounded?: boolean;
  readonly animate?: boolean;
  readonly children?: ReactNode;
}

export function SentCard({
  heading,
  next,
  caip2,
  networkName,
  hash,
  txState,
  header,
  grounded = false,
  animate = false,
  children,
}: SentCardProps) {
  const { receipt: text, wallet: walletText } = useText();
  const [elapsed, setElapsed] = useState(0);
  const isFailed = txState?.kind === 'failed';
  const isIncluded = txState?.kind === 'included';

  useEffect(() => {
    setElapsed(0);
    if (isFailed) return undefined;
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1);
    }, 1_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [hash, isFailed]);

  const resolvedHeading = isFailed
    ? walletText.txFailed(networkName ?? caip2)
    : isIncluded
      ? walletText.txIncluded(networkName ?? caip2)
      : heading;
  const failedNext = isFailed && txState.isContractBusy ? walletText.txContractBusyNext : walletText.txFailedNext;
  const resolvedNext = isFailed ? failedNext : isIncluded ? walletText.txIncludedNext : next;

  return (
    <StatusCard
      takesFocus
      isActive={!isFailed}
      header={header}
      grounded={grounded}
      animate={animate}
      contentKey={txState?.kind ?? 'pending'}
      look={isFailed ? { variant: 'warning', Icon: AlertTriangleIcon } : { variant: 'info', Icon: SendIcon }}
      heading={resolvedHeading}
      lines={[resolvedNext]}
    >
      {isFailed ? null : (
        <div className="flex flex-col gap-2">
          <ProgressSteps done={isIncluded ? 1 : 0} />
          {networkName === undefined ? null : (
            <p className="text-xs text-muted-foreground tabular-nums">
              {walletText.watchingElapsed(networkName, formatStopwatch(elapsed))}
            </p>
          )}
        </div>
      )}
      {children}
      {hash === undefined ? null : (
        <FactList className="border-t pt-6">
          <Fact name={text.payment}>
            <TransactionLink caip2={caip2} hash={hash} />
          </Fact>
        </FactList>
      )}
    </StatusCard>
  );
}
