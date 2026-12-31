import { cn } from 'cn';
import { ChevronDownIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

interface DisclosureProps extends Omit<ComponentProps<'details'>, 'title'> {
  readonly title: ReactNode;
}

/** A `details` element, because some of the sites have no script. */
function Disclosure({ title, className, children, ...props }: DisclosureProps) {
  return (
    <details data-slot="disclosure" className={cn('min-w-0', className)} {...props}>
      <summary className="flex min-h-11 list-none items-center justify-between gap-3 rounded-md py-2 text-sm font-medium transition-colors duration-150 ease-out select-none hover:text-primary [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out [[open]>summary>&]:rotate-180" />
      </summary>
      <div data-slot="disclosure-content" className="flex flex-col gap-3 pt-1 pb-3 text-sm text-pretty text-muted-foreground">
        {children}
      </div>
    </details>
  );
}

export { Disclosure };
