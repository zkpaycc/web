import { render, type RenderResult } from '@testing-library/react';
import { uiEn } from '@zkpay/i18n';
import type { ReactElement, ReactNode } from 'react';
import { UiProvider } from '@zkpay/ui/components/ui-provider';

function InEnglish({ children }: { readonly children: ReactNode }) {
  return <UiProvider strings={uiEn}>{children}</UiProvider>;
}

export function renderInEnglish(element: ReactElement): RenderResult {
  return render(element, { wrapper: InEnglish });
}
