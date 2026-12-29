import type { ReactNode } from 'react';

interface SectionProps {
  readonly title: string;
  readonly lead: ReactNode;
  readonly children: ReactNode;
}

export function SectionTitle({ children }: { readonly children: ReactNode }) {
  return (
    <h2 className="text-3xl/tight font-semibold tracking-[-0.03em] text-balance sm:text-4xl/tight lg:text-5xl/[1.08]">
      {children}
    </h2>
  );
}

export function Section({ title, lead, children }: SectionProps) {
  return (
    <section className="flex flex-col gap-8 py-12 sm:py-16 lg:gap-10 lg:py-24">
      <div className="flex max-w-3xl flex-col gap-3">
        <SectionTitle>{title}</SectionTitle>
        <p className="text-lg text-pretty text-muted-foreground">{lead}</p>
      </div>
      {children}
    </section>
  );
}
