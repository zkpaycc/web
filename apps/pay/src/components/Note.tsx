import type { ReactNode } from 'react';

export function Note({ children }: { readonly children: ReactNode }) {
  return <p className="text-sm text-pretty text-muted-foreground">{children}</p>;
}
