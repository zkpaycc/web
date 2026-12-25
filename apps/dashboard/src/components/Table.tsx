import type { ReactElement, ReactNode } from 'react';

export interface TableProps {
  readonly caption: string;
  readonly columns: readonly string[];
  /** Shown instead of a table without rows. */
  readonly empty: string;
  readonly children: readonly ReactNode[];
}

export function Table({ caption, columns, empty, children }: TableProps): ReactElement {
  if (children.length === 0) return <p className="zk-field__hint">{empty}</p>;
  return (
    <div className="zk-table-wrap">
      <table className="zk-table">
        <caption className="zk-sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
