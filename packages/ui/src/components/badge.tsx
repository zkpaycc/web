import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { ComponentProps } from 'react';

const badgeVariants = cva(
  'inline-flex w-fit max-w-full shrink-0 items-center gap-1.5 rounded-4xl border px-2.5 py-0.5 text-xs font-medium [&>svg]:pointer-events-none [&>svg]:size-3.5 [&>svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'border-border bg-secondary text-secondary-foreground',
        outline: 'border-border text-foreground',
        info: 'border-info/30 bg-info-subtle text-info contrast-more:border-info',
        success: 'border-success/30 bg-success-subtle text-success contrast-more:border-success',
        warning: 'border-warning/30 bg-warning-subtle text-warning contrast-more:border-warning',
        destructive: 'border-destructive/30 bg-destructive-subtle text-destructive contrast-more:border-destructive',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

function Badge({ className, variant, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, type BadgeVariant };
