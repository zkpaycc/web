import { cn } from 'cn';
import type { ComponentProps, ReactNode } from 'react';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@zkpay/ui/components/table';

interface TextTableProps {
  readonly label: string;
  readonly columns: readonly ReactNode[];
  /** Whether the columns after the first hold figures, which are easier to compare one below the other. */
  readonly hasFigures?: boolean;
  /** Every cell then needs a `data-label`, which a phone shows in front of the value. */
  readonly stacks?: boolean;
  /** Its rows. */
  readonly children: ReactNode;
}

/** A table among paragraphs. */
export function TextTable({ label, columns, hasFigures = false, stacks = false, children }: TextTableProps) {
  return (
    <div data-slot="text-table" className="rounded-xl border bg-card text-card-foreground">
      <Table
        label={label}
        data-stacks={stacks ? '' : undefined}
        className={cn(
          'max-sm:[&_:is(td,th)]:px-1.5 [&_code]:wrap-normal',
          hasFigures ? 'tabular-nums [&_:is(td,th):not(:first-child)]:text-end' : '[&_tbody_:is(td,th)]:align-top',
        )}
      >
        <TableHeader>
          <TableRow>
            {columns.map((column, index) => (
              <TableHead key={index} className="py-3 align-bottom whitespace-normal">
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}

/** What its row is about. */
export function RowHead({ className, ...props }: ComponentProps<'th'>) {
  return (
    <TableHead
      scope="row"
      className={cn('h-auto py-3 text-sm whitespace-normal text-foreground', className)}
      {...props}
    />
  );
}
