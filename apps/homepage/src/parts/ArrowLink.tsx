import { cn } from 'cn';
import { ArrowRightIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

export function ArrowLink({ className, children, ...props }: ComponentProps<'a'>) {
  return (
    <a
      className={cn(
        'group/link inline-flex min-h-11 items-center gap-1.5 rounded-xs text-sm font-medium text-primary underline-offset-4 transition-colors duration-150 ease-out hover:text-primary-hover hover:underline',
        className,
      )}
      {...props}
    >
      {children}
      <ArrowRightIcon
        aria-hidden="true"
        className="size-3.5 shrink-0 transition-transform duration-200 ease-out group-hover/link:translate-x-0.5 rtl:group-hover/link:-translate-x-0.5"
      />
    </a>
  );
}
