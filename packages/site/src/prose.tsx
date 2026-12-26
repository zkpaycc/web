import { cn } from 'cn';
import type { ComponentProps } from 'react';

const PROSE_CLASSES = cn(
  '@container prose max-w-none text-pretty prose-theme',
  'prose-headings:scroll-mt-24 prose-headings:font-semibold prose-headings:tracking-tight prose-headings:text-balance',
  'prose-h1:text-3xl prose-h1:not-last:mb-5 sm:prose-h1:text-4xl',
  'prose-h2:mb-4 prose-h2:text-xl prose-h2:not-first:mt-12 sm:prose-h2:text-2xl',
  'prose-h3:mb-2 prose-h3:text-lg prose-h3:not-first:mt-8',
  '**:data-[slot=alert]:not-first:mt-6 **:data-[slot=alert]:not-last:mb-6',
  '**:data-[slot=code-block]:not-first:mt-6 **:data-[slot=code-block]:not-last:mb-6',
  '**:data-[slot=text-table]:not-first:mt-6 **:data-[slot=text-table]:not-last:mb-6 prose-table:my-0',
  'prose-a:rounded-xs prose-a:decoration-1 prose-a:underline-offset-4 prose-a:hover:decoration-2',
  'prose-code:rounded-sm prose-code:bg-foreground/6 prose-code:box-decoration-clone prose-code:px-1.5 prose-code:py-0.5 prose-code:font-normal prose-code:wrap-anywhere prose-code:before:content-none prose-code:after:content-none',
  'prose-a:prose-code:bg-transparent prose-a:prose-code:px-0',
);

export function Prose({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="prose" className={cn(PROSE_CLASSES, className)} {...props} />;
}
