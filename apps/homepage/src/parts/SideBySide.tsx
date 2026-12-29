import { headingId } from '@zkpay/site';
import type { ReactNode } from 'react';

interface SideBySideProps {
  readonly title: string;
  readonly aside?: ReactNode;
  readonly children: ReactNode;
}

export function SideBySide({ title, aside, children }: SideBySideProps) {
  return (
    <section
      id={headingId(title)}
      className="grid scroll-mt-18 grid-cols-1 gap-x-16 gap-y-8 py-14 sm:py-20 lg:grid-cols-12 lg:py-28"
    >
      <div className="self-start lg:sticky lg:top-24 lg:col-span-4">
        <h2 className="text-3xl/tight font-semibold tracking-[-0.03em] text-balance sm:text-4xl/tight">{title}</h2>
        {aside === undefined ? null : <div className="mt-4 text-pretty text-muted-foreground">{aside}</div>}
      </div>
      <div className="min-w-0 lg:col-span-8">{children}</div>
    </section>
  );
}
