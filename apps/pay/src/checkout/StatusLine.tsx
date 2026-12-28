import { Spinner } from '@zkpay/ui/components/spinner';
import type { ReactNode } from 'react';

interface StatusLineProps {
  readonly title: string;
  readonly isChecking: boolean;
  readonly blindSpot: string | undefined;
  readonly children: ReactNode;
}

export function StatusLine({ title, isChecking, blindSpot, children }: StatusLineProps) {
  return (
    <div data-slot="status-line" className="flex items-start gap-3 text-sm">
      <span aria-hidden="true" className="flex h-5 w-4 shrink-0 items-center justify-center">
        {isChecking ? (
          <Spinner className="text-muted-foreground" />
        ) : (
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full rounded-full bg-primary/60 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2.5 rounded-full bg-primary forced-colors:bg-[CanvasText]" />
          </span>
        )}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="font-medium">{title}</p>
        <p className="text-pretty text-muted-foreground">{children}</p>
        {blindSpot === undefined ? null : <p className="pt-1 text-pretty text-muted-foreground">{blindSpot}</p>}
      </div>
    </div>
  );
}
