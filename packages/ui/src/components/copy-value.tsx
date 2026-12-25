import { cn } from 'cn';
import type { ComponentProps } from 'react';

interface CopyValueProps extends ComponentProps<'bdi'> {
  /** For what may take several lines. In a box of its own, each of them starts on the left in every language. */
  readonly long?: boolean;
}

/** One click selects all of it, so nobody copies half an address. */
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
