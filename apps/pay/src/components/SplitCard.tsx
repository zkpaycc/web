import { Card } from '@zkpay/ui/components/card';
import { cn } from 'cn';
import type { ReactNode } from 'react';

interface SplitCardProps {
  readonly header?: ReactNode;
  readonly side?: ReactNode;
  readonly footer?: ReactNode;
  readonly children: ReactNode;
}

export function SplitCard({ header = null, side = null, footer = null, children }: SplitCardProps) {
  return (
    <Card className="gap-0 overflow-hidden rounded-3xl py-0 shadow-stage">
      {header}
      <div className={cn('grid grid-cols-1', side !== null && 'md:grid-cols-[minmax(0,1fr)_20.5rem]')}>
        <div className={cn('flex min-w-0 flex-col gap-6 p-5 sm:p-8', footer !== null && 'md:pb-5')}>{children}</div>
        {side === null ? null : (
          <div className="min-w-0 px-5 pb-5 sm:px-8 sm:pb-8 md:border-s md:bg-muted/35 md:pt-8">{side}</div>
        )}
      </div>
      {footer === null ? null : <div className="border-t bg-muted/20 px-5 py-4 sm:px-8">{footer}</div>}
    </Card>
  );
}
