import { headingId } from '@zkpay/site';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import type { Entry } from '../content.ts';
import { Text } from './Text.tsx';

export function Answers({ entries }: { readonly entries: readonly Entry[] }) {
  return (
    <div className="divide-y border-y">
      {entries.map(({ title, html }) => (
        <Disclosure
          key={title}
          id={headingId(title)}
          className="scroll-mt-24 py-1.5"
          title={<h3 className="py-1 text-base font-medium text-pretty sm:text-lg">{title}</h3>}
        >
          <Text of={html} className="max-w-2xl pb-2" />
        </Disclosure>
      ))}
    </div>
  );
}
