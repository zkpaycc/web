import { cn } from 'cn';
import type { ComponentProps } from 'react';

interface CopyValueProps extends ComponentProps<'bdi'> {
  readonly long?: boolean;
}

function CopyValue({ long = false, className, ...props }: CopyValueProps) {
  return (
    <bdi
      data-slot="copy-value"
      dir="ltr"
      translate="no"
      className={cn(
        'font-mono select-all in-[a,button,label]:select-auto',
        long && 'inline-block max-w-full wrap-anywhere',
        className,
      )}
      {...props}
    />
  );
}

export { CopyValue };
