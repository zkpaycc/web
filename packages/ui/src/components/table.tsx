import { cn } from 'cn';
import type { ComponentProps } from 'react';

interface TableProps extends ComponentProps<'table'> {
  /** Names the scroll area, which takes the focus so that a keyboard can scroll it. */
  readonly label: string;
}

function Table({ label, className, ...props }: TableProps) {
  return (
    <div
      data-slot="table-container"
      role="group"
      aria-label={label}
      tabIndex={0}
      className="relative w-full overflow-x-auto"
    >
      <table data-slot="table" className={cn('w-full text-sm', className)} {...props} />
    </div>
  );
}

function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead data-slot="table-header" className={cn('bg-muted/35 [&_tr]:border-b', className)} {...props} />;
}

function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return (
    <tbody data-slot="table-body" className={cn('[&_tr:last-child]:border-0', className)} {...props} />
  );
}

function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return (
    <tr
      data-slot="table-row"
      className={cn('border-b transition-colors duration-150 ease-out', className)}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      data-slot="table-head"
      scope="col"
      className={cn(
        'h-11 px-3 text-start align-middle text-xs font-medium whitespace-nowrap text-muted-foreground first:ps-(--table-inset,--spacing(3)) last:pe-(--table-inset,--spacing(3))',
        className,
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        'p-3 align-middle first:ps-(--table-inset,--spacing(3)) last:pe-(--table-inset,--spacing(3))',
        className,
      )}
      {...props}
    />
  );
}

export { Table, TableBody, TableCell, TableHead, TableHeader, TableRow };
