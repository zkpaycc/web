import type { ReactNode } from 'react';
import { Container } from './Container.tsx';

export function MutedBand({ children }: { readonly children: ReactNode }) {
  return (
    <div className="border-y bg-muted/35 contrast-more:bg-background">
      <Container>{children}</Container>
    </div>
  );
}
