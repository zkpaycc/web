import type { ReactNode } from 'react';

export const STEP_NUMBER = /^(\d+)\. /;

export function headingId(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

interface HeadingProps {
  readonly level?: 2 | 3;
  readonly title: string;
  readonly stepNumber?: string | undefined;
  readonly children?: ReactNode;
}

/** A heading that links to itself, so that a reader can send somebody the address of its section. */
export function Heading({ level = 2, title, stepNumber, children = title }: HeadingProps) {
  const Tag = level === 2 ? 'h2' : 'h3';
  const id = headingId(title);
  return (
    <Tag id={id} data-step={stepNumber}>
      <a
        href={`#${id}`}
        className="not-prose relative rounded-xs before:absolute before:inset-x-0 before:-inset-y-3 after:ms-2 after:font-normal after:text-muted-foreground after:opacity-0 after:content-['#'/''] hover:after:opacity-100 focus-visible:after:opacity-100"
      >
        {children}
      </a>
    </Tag>
  );
}
