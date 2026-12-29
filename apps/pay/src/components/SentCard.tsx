import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { SendIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { ProgressSteps } from '../checkout/ProgressSteps.tsx';
import { useText } from '../language.tsx';
import { StatusCard } from './StatusCard.tsx';
import { TransactionLink } from './TransactionLink.tsx';

interface SentCardProps {
  readonly heading: string;
  readonly next: string;
  readonly caip2: string;
  readonly hash: string;
  readonly children?: ReactNode;
}

/** Takes the focus from the button that sent the transaction and is gone now. */
export function SentCard({ heading, next, caip2, hash, children }: SentCardProps) {
  const { receipt: text } = useText();
  return (
    <StatusCard takesFocus look={{ variant: 'info', Icon: SendIcon }} heading={heading} lines={[next]}>
      <ProgressSteps done={0} />
      {children}
      <FactList className="border-t pt-6">
        <Fact name={text.payment}>
          <TransactionLink caip2={caip2} hash={hash} />
        </Fact>
      </FactList>
    </StatusCard>
  );
}
