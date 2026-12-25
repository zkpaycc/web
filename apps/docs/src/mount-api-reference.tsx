import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiReference } from './ApiReference.tsx';
import { OPENAPI_URL } from './openapi-url.ts';

export function mountApiReference(container: HTMLElement): void {
  createRoot(container).render(
    <StrictMode>
      <ApiReference url={OPENAPI_URL} />
    </StrictMode>,
  );
}
