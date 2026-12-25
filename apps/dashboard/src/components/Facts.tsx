import type { ReactElement, ReactNode } from 'react';

/** Short facts, each with its name. */
export function Facts({
  rows,
}: {
  readonly rows: readonly (readonly [name: string, value: ReactNode])[];
}): ReactElement {
  return (
    <dl className="zk-kv-list">
      {rows.map(([name, value]) => (
        <div key={name} className="zk-kv-row">
          <dt className="zk-kv-row__key">{name}</dt>
          <dd className="zk-kv-row__val">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
