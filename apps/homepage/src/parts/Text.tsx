import { Prose } from '@zkpay/site/prose';
import { cn } from 'cn';
import type { ReactElement } from 'react';

/** A string is HTML that `renderMarkdown` made. */
export type TextContent = string | ReactElement;

interface TextProps {
  readonly of: TextContent;
  readonly className?: string;
}

export function Text({ of, className }: TextProps) {
  const classes = cn(
    'text-muted-foreground',
    '**:data-[slot=text-table]:rounded-3xl **:data-[slot=text-table]:shadow-xs sm:**:data-[slot=text-table]:[--table-inset:--spacing(8)]',
    className,
  );
  return typeof of === 'string' ? (
    <Prose className={classes} dangerouslySetInnerHTML={{ __html: of }} />
  ) : (
    <Prose className={classes}>{of}</Prose>
  );
}
