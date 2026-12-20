import type { ReactElement, ReactNode } from 'react';

export interface CopyValueProps {
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * Wraps never-localized copy values (`address`, `id`, `ref`, `txHash`, `copyAmount`)
 * so they always render left-to-right in monospace and are skipped by browser translation (`DS-03`).
 */
export function CopyValue({ children, className }: CopyValueProps): ReactElement {
  return (
    <bdi dir="ltr" translate="no" className={className !== undefined ? `zk-mono ${className}` : 'zk-mono'}>
      {children}
    </bdi>
  );
}
