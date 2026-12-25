import { Card } from '@zkpay/ui/components/card';
import { cn } from 'cn';
import type { ReactNode } from 'react';

interface SplitCardProps {
  readonly side?: ReactNode;
  readonly footer?: ReactNode;
  readonly children: ReactNode;
}

export function SplitCard({ side = null, footer = null, children }: SplitCardProps) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className={cn('grid grid-cols-1', side !== null && 'md:grid-cols-[minmax(0,1fr)_20rem]')}>
        <div className="flex min-w-0 flex-col gap-6 p-5 sm:p-8">{children}</div>
        {side === null ? null : (
          <div className="min-w-0 px-5 pb-5 sm:px-8 sm:pb-8 md:border-s md:bg-muted/50 md:pt-8">{side}</div>
        )}
      </div>
      {footer === null ? null : <div className="border-t px-5 py-4 sm:px-8">{footer}</div>}
    </Card>
  );
}
