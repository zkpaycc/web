import { createRoot } from 'react-dom/client';
import copies from 'virtual:page-copies';
import { uiEn } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { fetchOpenApiDocument, groupOperations } from './openapi.ts';
import { OPENAPI_URL } from './openapi-url.ts';
import { API_PATH } from './paths.ts';
import { passagesOf, type Passage } from './search.ts';
import { SearchDialog } from './SearchDialog.tsx';

const PATIENCE_MS = 10_000;
const CONTAINER_ID = 'search';

const PAGES = passagesOf(copies);

async function loadRoutes(): Promise<Passage[]> {
  const document = await fetchOpenApiDocument(OPENAPI_URL, AbortSignal.timeout(PATIENCE_MS));
  return groupOperations(document).flatMap((group) =>
    group.operations.map(({ id, summary, method, name, description }) => ({
      href: `${API_PATH}#${id}`,
      title: summary,
      partOf: `API reference, ${group.title}`,
      text: `${method} ${name} ${description}`.trim(),
    })),
  );
}

export function openSearch(opener: HTMLElement | null): void {
  if (document.getElementById(CONTAINER_ID) !== null) return;
  const container = document.body.appendChild(document.createElement('div'));
  container.id = CONTAINER_ID;
  const root = createRoot(container);
  const close = (): void => {
    root.unmount();
    container.remove();
    opener?.focus();
  };
  root.render(
    <UiProvider strings={uiEn}>
      <SearchDialog
        pages={PAGES}
        loadRoutes={loadRoutes}
        onClose={close}
        visit={(href) => {
          window.location.assign(href);
        }}
      />
    </UiProvider>,
  );
}
