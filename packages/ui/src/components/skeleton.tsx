import { cn } from 'cn';
import type { ComponentProps } from 'react';
import { buttonVariants, type ButtonProps } from '@zkpay/ui/components/button';

function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div data-slot="skeleton" className={cn('animate-pulse rounded-md bg-secondary forced-colors:bg-[GrayText]', className)} {...props} />
  );
}

interface ButtonSkeletonProps extends ComponentProps<'div'> {
  readonly size?: ButtonProps['size'];
}

function ButtonSkeleton({ size, className, ...props }: ButtonSkeletonProps) {
  return (
    <Skeleton
      aria-hidden="true"
      className={cn(buttonVariants({ variant: 'secondary', size }), 'pointer-events-none *:invisible', className)}
      {...props}
    />
  );
}

export { ButtonSkeleton, Skeleton };
