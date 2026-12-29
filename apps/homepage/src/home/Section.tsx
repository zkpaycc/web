import type { ReactNode } from 'react';
import { Prose } from '@zkpay/site/prose';

interface SectionProps {
  readonly title: string;
  readonly lead: ReactNode;
  readonly children: ReactNode;
}

export function Section({ title, lead, children }: SectionProps) {
  return (
    <section className="grid grid-cols-1 gap-x-16 gap-y-8 py-16 sm:py-20 lg:grid-cols-[4fr_7fr] lg:py-24">
      <div className="lg:sticky lg:top-10 lg:self-start">
        <h2 className="text-2xl/tight font-semibold tracking-tight text-balance sm:text-3xl/tight lg:text-4xl/tight">
          {title}
        </h2>
        <p className="mt-4 text-pretty text-muted-foreground">{lead}</p>
      </div>
      <Prose className="min-w-0">{children}</Prose>
    </section>
  );
}
