import type { CSSProperties } from 'react';

/** As large as fits into one line of the nearest `@container`, but never too small to read. */
export function MainAmount({ children }: { readonly children: string }) {
  return (
    <span
      style={{ '--characters': children.length } as CSSProperties}
      className="block text-[length:clamp(1.25rem,165cqi/var(--characters),2.25rem)] leading-tight font-semibold tracking-tight wrap-anywhere tabular-nums"
    >
      <bdi>{children}</bdi>
    </span>
  );
}
