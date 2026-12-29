import { headingId } from '@zkpay/site';
import type { TitledText } from './Cards.tsx';
import { Text } from './Text.tsx';

export function Points({ points }: { readonly points: readonly TitledText[] }) {
  return (
    <div className="divide-y border-y">
      {points.map(({ title, text }) => (
        <article key={title} id={headingId(title)} className="scroll-mt-24 py-6 sm:py-7">
          <h3 className="text-lg font-semibold tracking-tight text-pretty sm:text-xl">{title}</h3>
          <Text of={text} className="mt-2 max-w-2xl" />
        </article>
      ))}
    </div>
  );
}
