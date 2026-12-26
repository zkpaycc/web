import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cn } from 'cn';
import type { ComponentProps } from 'react';

/** A table right inside a card reaches its edges and lines up with the text of its header. */
const FULL_WIDTH_TABLE_CLASSES =
  'has-[>[data-slot=table-container]:first-child]:pt-0 has-[>[data-slot=table-container]:last-child]:pb-0 *:data-[slot=table-container]:[--table-inset:var(--card-spacing)]';

function Card({ className, size = 'default', ...props }: ComponentProps<'div'> & { size?: 'default' | 'sm' }) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        'group/card flex min-w-0 flex-col gap-(--card-spacing) rounded-2xl border bg-card py-(--card-spacing) text-card-foreground shadow-xs [--card-spacing:--spacing(5)] data-[size=sm]:[--card-spacing:--spacing(4)] sm:data-[size=default]:[--card-spacing:--spacing(6)]',
        FULL_WIDTH_TABLE_CLASSES,
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        'grid auto-rows-min items-start gap-y-1 px-(--card-spacing) *:col-start-1 has-data-[slot=card-action]:@container/card-header has-data-[slot=card-action]:grid-cols-[minmax(0,1fr)_auto]',
        className,
      )}
      {...props}
    />
  );
}

/** A real heading, `h2` unless `render` names another level. */
function CardTitle({ className, render, ...props }: useRender.ComponentProps<'h2'>) {
  return useRender({
    defaultTagName: 'h2',
    props: mergeProps<'h2'>(
      { className: cn('text-base font-semibold text-balance group-data-[size=sm]/card:text-sm', className) },
      props,
    ),
    render,
    state: { slot: 'card-title' },
  });
}

function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      data-slot="card-description"
      className={cn('text-sm text-pretty text-muted-foreground', className)}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        'mt-2 justify-self-start @3xs/card-header:col-start-2 @3xs/card-header:row-span-2 @3xs/card-header:row-start-1 @3xs/card-header:ms-4 @3xs/card-header:mt-0 @3xs/card-header:justify-self-end',
        className,
      )}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-content"
      className={cn('flex min-w-0 flex-col gap-4 px-(--card-spacing)', className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        'flex flex-wrap items-center gap-2 px-(--card-spacing) [.border-t]:pt-(--card-spacing)',
        className,
      )}
      {...props}
    />
  );
}

export { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
