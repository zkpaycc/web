import { headingId } from '@zkpay/site';
import type { ReactNode } from 'react';

interface SectionProps {
  readonly title: string | readonly string[];
  readonly lead?: ReactNode;
  readonly children: ReactNode;
}

export function Section({ title, lead, children }: SectionProps) {
  const sentences = typeof title === 'string' ? [title] : title;
  return (
    <section
      id={headingId(sentences.join(' '))}
      className="flex scroll-mt-18 flex-col gap-10 py-14 sm:py-20 lg:gap-14 lg:py-28"
    >
      <div className="max-w-3xl">
        <h2 className="text-3xl/tight font-semibold tracking-[-0.03em] text-balance sm:text-4xl/tight lg:text-5xl/[1.06]">
          {sentences.map((sentence) => (
            <span key={sentence} className="block">
              {sentence}{' '}
            </span>
          ))}
        </h2>
        {lead === undefined ? null : <div className="mt-5 text-lg text-pretty text-muted-foreground">{lead}</div>}
      </div>
      {children}
    </section>
  );
}
