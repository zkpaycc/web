// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { uiEn } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Passage } from './search.ts';
import { SearchDialog } from './SearchDialog.tsx';

const passage = (title: string): Passage => ({ href: `/${title.toLowerCase()}`, title, page: 'Guides', text: `About ${title}.` });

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

  beforeEach(async () => {
    close.mockClear();
    visit.mockClear();
    render(
      <UiProvider strings={uiEn}>
        <SearchDialog
          load={[
            () => Promise.resolve([passage('Webhooks'), passage('Web')]),
            () => Promise.resolve([passage('Webhook-route')]),
            () => Promise.reject(new Error('offline')),
          ]}
          onClose={close}
          visit={visit}
        />
      </UiProvider>,
    );
    await screen.findByRole('dialog');
  });

  afterEach(cleanup);

  it('lists what it finds in every source, also when one of them does not load', async () => {
    search('web');

    expect(await screen.findAllByRole('option')).toHaveLength(3);
    expect(selected()).toBe('/web');
  });

  it('is used with the arrow keys and Enter, and goes round at both ends', async () => {
    search('web');
    await screen.findAllByRole('option');
    fireEvent.keyDown(input(), { key: 'ArrowUp' });
    expect(selected()).toBe('/webhook-route');

    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'Enter' });

    expect(visit).toHaveBeenCalledExactlyOnceWith('/webhooks');
    expect(close).toHaveBeenCalledOnce();
  });

  it('says when nothing has the words, and only then', async () => {
    expect(screen.queryByText(/Nothing found/)).toBeNull();
    search('zebra');

    expect(await screen.findByText('Nothing found for "zebra".')).toBeTruthy();
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(visit).not.toHaveBeenCalled();
  });
});
