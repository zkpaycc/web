import { cn } from 'cn';
import { LoaderCircleIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

function Spinner({ className, ...props }: ComponentProps<'svg'>) {
  return (
    <LoaderCircleIcon
      data-slot="spinner"
      aria-hidden="true"
      className={cn('size-4 animate-spin', className)}
      {...props}
    />
  );
}

export { Spinner };
