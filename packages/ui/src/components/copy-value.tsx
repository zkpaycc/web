import { cn } from 'cn';
import type { ComponentProps } from 'react';

/** An address, id, ref, tx hash or exact amount: left to right in every language, and never translated. */
function CopyValue({ className, ...props }: ComponentProps<'bdi'>) {
  return <bdi data-slot="copy-value" dir="ltr" translate="no" className={cn('font-mono', className)} {...props} />;
}

export { CopyValue };
