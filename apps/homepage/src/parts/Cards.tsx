import { cn } from 'cn';
import { headingId } from '@zkpay/site';
import { Text, type TextContent } from './Text.tsx';

export interface TitledText {
  readonly title: string;
  readonly text: TextContent;
}

const COLUMN_CLASSES = {
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
} as const;

interface CardsProps {
  readonly cards: readonly TitledText[];
  readonly columns: keyof typeof COLUMN_CLASSES;
  readonly titleTag: 'h2' | 'h3';
}

export function Cards({ cards, columns, titleTag: Title }: CardsProps) {
  return (
    <div className={cn('grid grid-cols-1 gap-5 lg:gap-6', COLUMN_CLASSES[columns])}>
      {cards.map(({ title, text }) => (
        <article
          key={title}
          id={headingId(title)}
          className="min-w-0 scroll-mt-24 rounded-3xl border bg-card p-6 text-card-foreground shadow-xs sm:p-8"
        >
          <Title className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">{title}</Title>
          <Text of={text} className="mt-2" />
        </article>
      ))}
    </div>
  );
}
