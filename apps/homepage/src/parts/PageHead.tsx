import type { ReactNode } from 'react';
import { Container } from './Container.tsx';
import { Text, type TextContent } from './Text.tsx';

interface PageHeadProps {
  readonly title: string;
  readonly lead: TextContent;
  readonly children?: ReactNode;
}

export function PageHead({ title, lead, children }: PageHeadProps) {
  return (
    <div className="border-b bg-hero-surface">
      <Container className="py-12 sm:py-16 lg:py-20">
        <h1 className="max-w-4xl text-4xl/[1.05] font-semibold tracking-[-0.035em] text-balance sm:text-5xl/[1.05] lg:text-6xl/[1.03]">
          {title}
        </h1>
        <Text of={lead} className="mt-5 max-w-2xl prose-p:text-lg sm:prose-p:text-xl/relaxed" />
        {children === undefined ? null : <div className="mt-8 flex flex-wrap gap-3">{children}</div>}
      </Container>
    </div>
  );
}
