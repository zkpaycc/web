import { createRoot } from 'react-dom/client';
import { uiEn } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { fetchOpenApiDocument, groupOperations } from './openapi.ts';
import { OPENAPI_URL } from './openapi-url.ts';
import { API_PATH } from './paths.ts';
import { passagesOf, type Passage } from './search.ts';
import { SearchDialog } from './SearchDialog.tsx';

const PATIENCE_MS = 10_000;

async function loadGuides(): Promise<Passage[]> {
  const { default: copies } = await import('virtual:page-copies');
  return passagesOf(copies);
}

async function loadRoutes(): Promise<Passage[]> {
  const document = await fetchOpenApiDocument(OPENAPI_URL, AbortSignal.timeout(PATIENCE_MS));
  return groupOperations(document).flatMap((group) =>
    group.operations.map(({ id, summary, method, name, description }) => ({
      href: `${API_PATH}#${id}`,
      title: summary,
      page: `API reference, ${group.title}`,
      text: `${method} ${name} ${description}`.trim(),
    })),
  );
}

const SOURCES = [loadGuides, loadRoutes];

export function openSearch(opener: HTMLElement | null): void {
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  const close = (): void => {
    root.unmount();
    container.remove();
    opener?.focus();
  };
  root.render(
    <UiProvider strings={uiEn}>
      <SearchDialog
        load={SOURCES}
        onClose={close}
        visit={(href) => {
          window.location.assign(href);
        }}
      />
    </UiProvider>,
  );
}
