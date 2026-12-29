import { cn } from 'cn';
import type { ReactNode } from 'react';

interface PictureProps {
  readonly label: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/** A screen of zkpay to look at. Nothing in it can be pressed, so draw its buttons as text. */
export function Picture({ label, className, children }: PictureProps) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn('rounded-2xl border bg-card text-card-foreground select-none', className)}
    >
      {children}
    </div>
  );
}
