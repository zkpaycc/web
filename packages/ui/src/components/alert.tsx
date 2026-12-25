import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { ComponentProps } from 'react';

const alertVariants = cva(
  "group/alert relative grid w-full rounded-lg border px-4 py-3 text-start text-sm text-foreground has-[>svg]:grid-cols-[auto_minmax(0,1fr)] has-[>svg]:gap-x-3 [&>svg]:row-span-3 [&>svg]:translate-y-0.5 [&>svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-card [&>svg]:text-muted-foreground',
        info: 'border-info/30 bg-info-subtle contrast-more:border-info [&>svg]:text-info',
        success: 'border-success/30 bg-success-subtle contrast-more:border-success [&>svg]:text-success',
        warning: 'border-warning/30 bg-warning-subtle contrast-more:border-warning [&>svg]:text-warning',
        destructive: 'border-destructive/30 bg-destructive-subtle contrast-more:border-destructive [&>svg]:text-destructive',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

type AlertVariant = NonNullable<VariantProps<typeof alertVariants>['variant']>;

function Alert({ className, variant, ...props }: ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      data-variant={variant ?? 'default'}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-title"
      className={cn('font-medium not-last:mb-1 group-has-[>svg]/alert:col-start-2', className)}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        'flex flex-col gap-2 text-pretty text-muted-foreground group-has-[>svg]/alert:col-start-2',
        className,
      )}
      {...props}
    />
  );
}

function AlertActions({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-actions"
      className={cn('mt-3 flex flex-wrap gap-2 group-has-[>svg]/alert:col-start-2', className)}
      {...props}
    />
  );
}

export { Alert, AlertActions, AlertDescription, AlertTitle, type AlertVariant };
