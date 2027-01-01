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
  readonly header?: ReactNode;
  readonly takesFocus?: boolean;
  readonly isActive?: boolean;
  readonly grounded?: boolean;
  readonly animate?: boolean;
  readonly contentKey?: string | undefined;
  readonly news?: string | undefined;
  readonly children?: ReactNode;
}

export function StatusCard({
  look: { variant, Icon },
  heading,
  lines,
  header = null,
  takesFocus = false,
  isActive = false,
  grounded = false,
  animate = false,
  contentKey,
  news,
  children,
}: StatusCardProps) {
  return (
    <Card
      data-slot="status-card"
      className={cn(
        'gap-0 overflow-hidden rounded-3xl py-0 shadow-stage transition-colors duration-300 ease-out',
        grounded && 'md:min-h-104',
        animate && 'motion-safe:animate-stage-enter',
        variant === 'success' && 'border-success/35 contrast-more:border-success',
      )}
    >
      {header}
      <CardContent
        className={cn(
          'flex-1 gap-6 py-6 transition-colors duration-300 ease-out sm:py-8',
          variant === 'success' && 'bg-linear-to-b from-success-subtle/65 to-card to-45% contrast-more:bg-none',
        )}
      >
        <div
          key={contentKey}
          className={cn('flex flex-col gap-6', animate && 'motion-safe:animate-stage-enter')}
        >
          <div className="flex flex-col gap-4 sm:flex-row">
            <span
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-full shadow-xs transition-colors duration-300 ease-out',
                ICON_CLASSES[variant],
              )}
            >
              {isActive ? (
                <LoaderCircleIcon aria-hidden="true" className="size-6 motion-safe:animate-spin" />
              ) : (
                <Icon className="size-6" />
              )}
            </span>
            <div className="flex min-w-0 flex-col gap-2 text-pretty">
              <PageHeading takesFocus={takesFocus} scrollsIntoViewOn={news}>
                {heading}
              </PageHeading>
              {lines.map((line) => (
                <p key={line}>
                  <WholeAmounts>{line}</WholeAmounts>
                </p>
              ))}
            </div>
          </div>
          {children}
        </div>
      </CardContent>
    </Card>
  );
}
