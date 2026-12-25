import { cn } from 'cn';
import type { ComponentProps, ReactNode } from 'react';

function FactList({ className, ...props }: ComponentProps<'dl'>) {
  return (
    <dl
      data-slot="fact-list"
      className={cn('grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]', className)}
      {...props}
    />
  );
}

interface FactProps {
  readonly name: ReactNode;
  readonly children: ReactNode;
}

function Fact({ name, children }: FactProps) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 sm:contents">
      <dt className="text-pretty text-muted-foreground">{name}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </div>
  );
}

export { Fact, FactList };
