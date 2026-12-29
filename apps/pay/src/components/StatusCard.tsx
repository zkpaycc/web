import { Card, CardContent } from '@zkpay/ui/components/card';
import type { StatusLook } from '@zkpay/ui/lib/payment-status';
import { WholeAmounts } from '@zkpay/ui/payment/whole-amounts';
import { cn } from 'cn';
import { LoaderCircleIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { PageHeading } from './PageHeading.tsx';

const ICON_CLASSES: Readonly<Record<StatusLook['variant'], string>> = {
  default: 'bg-secondary text-muted-foreground',
  info: 'bg-info-subtle text-info',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
};

interface StatusCardProps {
  readonly look: StatusLook;
  readonly heading: string;
  readonly lines: readonly string[];
  readonly takesFocus?: boolean;
  readonly isActive?: boolean;
  readonly children?: ReactNode;
}

export function StatusCard({
  look: { variant, Icon },
  heading,
  lines,
  takesFocus = false,
  isActive = false,
  children,
}: StatusCardProps) {
  return (
    <Card data-slot="status-card">
      <CardContent className="gap-6">
        <div className="flex flex-col gap-4 sm:flex-row">
          <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-full', ICON_CLASSES[variant])}>
            {isActive ? (
              <LoaderCircleIcon aria-hidden="true" className="size-6 motion-safe:animate-spin" />
            ) : (
              <Icon className="size-6" />
            )}
          </span>
          <div className="flex min-w-0 flex-col gap-2 text-pretty">
            <PageHeading takesFocus={takesFocus}>{heading}</PageHeading>
            {lines.map((line) => (
              <p key={line}>
                <WholeAmounts>{line}</WholeAmounts>
              </p>
            ))}
          </div>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
