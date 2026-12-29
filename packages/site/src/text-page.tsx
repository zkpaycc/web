import { cn } from 'cn';
import type { ComponentProps, ReactNode } from 'react';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { Prose } from './prose.tsx';

export interface Section {
  readonly id: string;
  readonly title: ReactNode;
}

const CONTENTS_TITLE = 'On this page';
/** With fewer sections than this, a list of them says nothing that a glance at the page doesn't. */
const MIN_SECTIONS = 3;

/** `followSections` marks the one in view. */
function SectionLinks({ sections }: { readonly sections: readonly Section[] }) {
  return (
    <ul data-slot="section-links" className="flex flex-col border-s">
      {sections.map(({ id, title }) => (
        <li key={id}>
          <a
            href={`#${id}`}
            className="-ms-px flex min-h-11 items-center border-s border-transparent py-1.5 ps-4 text-sm text-muted-foreground hover:text-foreground aria-[current=location]:border-primary aria-[current=location]:text-foreground xl:min-h-8"
          >
            {title}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Its first child is as wide as the text of a page, its second stands beside it on a wide screen. */
export function TextColumns({ children }: { readonly children: ReactNode }) {
  return <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_14rem] xl:gap-12">{children}</div>;
}

/** The title of a page, and a paragraph that says what it is about. */
export function Opening({ className, ...props }: ComponentProps<'div'>) {
  return <Prose className={cn('prose-p:text-lg prose-p:text-muted-foreground', className)} {...props} />;
}

interface TextPageProps {
  readonly opening: ReactNode;
  /** The part of the site that the page belongs to. */
  readonly eyebrow?: string | undefined;
  /** What a reader can do with the page as a whole. */
  readonly actions?: ReactNode;
  readonly sections: readonly Section[];
  readonly children: ReactNode;
}

/** A page to read. The list of its sections stands beside the text, or in front of it where there is no room. */
export function TextPage({ opening, eyebrow, actions, sections, children }: TextPageProps) {
  const hasContents = sections.length >= MIN_SECTIONS;
  return (
    <TextColumns>
      <div className="flex max-w-3xl min-w-0 flex-col gap-10">
        <div>
          {eyebrow === undefined ? null : <p className="mb-2 text-sm font-medium text-primary">{eyebrow}</p>}
          {opening}
          {actions}
        </div>
        {hasContents ? (
          <nav aria-label={CONTENTS_TITLE} className="-mt-4 xl:hidden">
            <Disclosure title={CONTENTS_TITLE} className="rounded-lg border bg-card px-4">
              <SectionLinks sections={sections} />
            </Disclosure>
          </nav>
        ) : null}
        {children}
      </div>
      {hasContents ? (
        <nav data-slot="contents" aria-label={CONTENTS_TITLE} className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] self-start overflow-y-auto xl:block">
          <p className="mb-3 text-sm font-medium">{CONTENTS_TITLE}</p>
          <SectionLinks sections={sections} />
        </nav>
      ) : null}
    </TextColumns>
  );
}
