import { cn } from 'cn';
import { ChevronDownIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <div
      data-slot="native-select-wrapper"
      className={cn('relative w-full has-[select:disabled]:opacity-50', className)}
    >
      <select
        data-slot="native-select"
        className="min-h-11 w-full min-w-0 appearance-none rounded-lg border border-input bg-card py-2 ps-3 pe-10 text-base text-foreground shadow-xs transition-[border-color,box-shadow,background-color] duration-200 ease-out hover:border-foreground/50 disabled:cursor-not-allowed aria-invalid:border-destructive md:text-sm"
        {...props}
      />
      <ChevronDownIcon className="pointer-events-none absolute inset-e-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}

export { NativeSelect };
