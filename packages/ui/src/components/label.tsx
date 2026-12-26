import { cn } from 'cn';
import type { ComponentProps } from 'react';

function Label({ className, ...props }: ComponentProps<'label'>) {
  return (
    <label
      data-slot="label"
      className={cn('flex items-center gap-2 text-sm font-medium select-none', className)}
      {...props}
    />
  );
}

export { Label };
