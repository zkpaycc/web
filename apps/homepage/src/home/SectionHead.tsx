import type { ReactNode } from 'react';

interface SectionHeadProps {
  readonly title: string | readonly string[];
  readonly children: ReactNode;
}

export function SectionHead({ title, children }: SectionHeadProps) {
  const sentences = typeof title === 'string' ? [title] : title;
  return (
    <div className="max-w-3xl">
      <h2 className="text-3xl/tight font-semibold tracking-[-0.03em] text-balance sm:text-4xl/tight lg:text-5xl/[1.06]">
        {sentences.map((sentence) => (
          <span key={sentence} className="block">
            {sentence}{' '}
          </span>
        ))}
      </h2>
      <p className="mt-5 text-lg text-pretty text-muted-foreground">{children}</p>
    </div>
  );
}
