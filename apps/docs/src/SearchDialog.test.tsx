// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { uiEn } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Passage } from './search.ts';
import { SearchDialog } from './SearchDialog.tsx';

const passage = (title: string): Passage => ({ href: `/${title.toLowerCase()}`, title, partOf: 'Guides', text: `About ${title}.` });

describe('SearchDialog', () => {
  const close = vi.fn();
  const visit = vi.fn();
  const input = (): HTMLElement => screen.getByRole('combobox', { name: 'Search the docs' });
  const search = (value: string): void => {
    fireEvent.change(input(), { target: { value } });
  };
  const selected = (): string | null | undefined =>
    screen.getAllByRole('option').find((option) => option.getAttribute('aria-selected') === 'true')?.getAttribute('href');

  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  const open = async (loadRoutes: () => Promise<readonly Passage[]>): Promise<void> => {
    render(
      <UiProvider strings={uiEn}>
        <SearchDialog
          pages={[passage('Webhooks'), passage('Web')]}
          loadRoutes={loadRoutes}
          onClose={close}
          visit={visit}
        />
      </UiProvider>,
    );
    await screen.findByRole('dialog');
  };
  const openWithRoutes = (): Promise<void> => open(() => Promise.resolve([passage('Webhook-route')]));

  beforeEach(() => {
    close.mockClear();
    visit.mockClear();
  });

  afterEach(cleanup);

  it('lists the pages and the routes that it finds', async () => {
    await openWithRoutes();
    search('web');

    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(selected()).toBe('/web');
  });

  it('still finds the pages when the routes do not load, and says what is missing', async () => {
    await open(() => Promise.reject(new Error('offline')));
    search('web');

    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(screen.getByText(/^The API routes did not load/)).toBeDefined();
  });

  it('is used with the arrow keys and Enter, and goes round at both ends', async () => {
    await openWithRoutes();
    search('web');
    fireEvent.keyDown(input(), { key: 'ArrowUp' });
    expect(selected()).toBe('/webhook-route');

    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'Enter' });

    expect(visit).toHaveBeenCalledExactlyOnceWith('/webhooks');
    expect(close).toHaveBeenCalledOnce();
  });

  it('says when nothing has the words, and only then', async () => {
    await openWithRoutes();
    expect(screen.queryByText(/Nothing found/)).toBeNull();
    search('zebra');

    expect(screen.getByText('Nothing found for "zebra".')).toBeTruthy();
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(visit).not.toHaveBeenCalled();
  });
});
