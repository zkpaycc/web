import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import type { ReactElement, ReactNode } from 'react';

export function Facts({
  rows,
}: {
  readonly rows: readonly (readonly [name: string, value: ReactNode])[];
}): ReactElement {
  return (
    <FactList>
      {rows.map(([name, value]) => (
        <Fact key={name} name={name}>
          {value}
        </Fact>
      ))}
    </FactList>
  );
}
