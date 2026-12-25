import { cn } from 'cn';
import type { ComponentProps } from 'react';

/** One click selects all of it, so nobody copies half an address. */
function CopyValue({ className, ...props }: ComponentProps<'bdi'>) {
  return (
    <bdi
      data-slot="copy-value"
      dir="ltr"
      translate="no"
      className={cn('font-mono select-all in-[a,button,label]:select-auto', className)}
      {...props}
    />
  );
}

export { CopyValue };
