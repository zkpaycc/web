import type { CSSProperties } from 'react';

export function MainAmount({ children }: { readonly children: string }) {
  return (
    <span
      style={{ '--characters': children.length } as CSSProperties}
      className="block text-[clamp(1.25rem,165cqi/var(--characters),2.25rem)] leading-tight font-semibold tracking-tight wrap-anywhere tabular-nums"
    >
      <bdi>{children}</bdi>
    </span>
  );
}
