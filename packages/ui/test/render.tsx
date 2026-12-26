import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { uiEn } from '../../i18n/src/ui.en.ts';

function InEnglish({ children }: { readonly children: ReactNode }) {
  return <UiProvider strings={uiEn}>{children}</UiProvider>;
}

export function renderInEnglish(element: ReactElement): RenderResult {
  return render(element, { wrapper: InEnglish });
}
