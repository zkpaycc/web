import { englishMessages } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { createRoot } from 'react-dom/client';
import { LiveDemo } from './LiveDemo.tsx';
import { listDemoNetworks } from './settings.ts';

export function mountDemo(container: HTMLElement): void {
  const [first, ...others] = listDemoNetworks();
  if (first === undefined) return;
  createRoot(container).render(
    <UiProvider strings={englishMessages.ui}>
      <LiveDemo networks={[first, ...others]} />
    </UiProvider>,
  );
}
