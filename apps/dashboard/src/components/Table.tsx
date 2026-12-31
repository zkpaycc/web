import { Card } from '@zkpay/ui/components/card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@zkpay/ui/components/empty';
import { Table as UiTable, TableBody, TableHead, TableHeader, TableRow } from '@zkpay/ui/components/table';
import { InboxIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useIsDesktop } from '../hooks/use-media-query.ts';

export interface TableColumn {
  readonly label: string;
  readonly align?: 'start' | 'end';
}

export interface TableProps {
  readonly caption: string;
  readonly columns: readonly (string | TableColumn)[];
  readonly empty: string;
  readonly emptyHint?: string;
  readonly emptyAction?: ReactNode;
  readonly emptyIcon?: ReactNode;
  readonly mobileCards?: readonly ReactNode[];
  readonly framed?: boolean;
  readonly children: readonly ReactNode[];
}

export function Table({
  caption,
  columns,
  empty,
  emptyHint,
  emptyAction,
  emptyIcon,
  mobileCards,
  framed = true,
  children,
}: TableProps): ReactElement {
  const isDesktop = useIsDesktop();

  if (children.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia>{emptyIcon ?? <InboxIcon />}</EmptyMedia>
          <EmptyTitle>{empty}</EmptyTitle>
          {emptyHint === undefined ? null : <EmptyDescription>{emptyHint}</EmptyDescription>}
        </EmptyHeader>
        {emptyAction === undefined ? null : <EmptyContent>{emptyAction}</EmptyContent>}
      </Empty>
    );
  }

  if (!isDesktop && mobileCards !== undefined) {
    return (
      <div className="flex flex-col gap-3 md:hidden" role="list" aria-label={caption}>
        {mobileCards}
      </div>
    );
  }

  const normalized = columns.map((col) => (typeof col === 'string' ? { label: col, align: 'start' as const } : col));

  const table = (
    <UiTable label={caption}>
      <caption className="sr-only">{caption}</caption>
      <TableHeader>
        <TableRow>
          {normalized.map(({ label, align }) => (
            <TableHead key={label} className={align === 'end' ? 'text-end' : undefined}>
              {label}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </UiTable>
  );

  if (!framed) {
    return mobileCards === undefined ? (
      table
    ) : (
      <div className="hidden md:block">{table}</div>
    );
  }

  return (
    <Card className={mobileCards === undefined ? 'overflow-hidden' : 'hidden overflow-hidden md:flex'}>
      {table}
    </Card>
  );
}
