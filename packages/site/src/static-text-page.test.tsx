// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderMarkdown } from './render-markdown.tsx';
import { markdownPage } from './static-text-page.tsx';

const pageWith = (sections: readonly string[]): string =>
  ['# Fees', 'What it costs.', ...sections.map((title) => `## ${title}\n\n### Detail\n\nText.`)].join('\n\n');

describe('markdownPage', () => {
  afterEach(cleanup);

  it('lists its sections, once for wide and once for narrow windows', () => {
    render(markdownPage(renderMarkdown(pageWith(['Who pays', 'With `curl`', 'No fee']))));

    const lists = screen.getAllByRole('navigation', { name: 'On this page' });
    expect(lists).toHaveLength(2);
    for (const list of lists) {
      const links = within(list).getAllByRole('link', { hidden: true });
      expect(links.map((link) => [link.getAttribute('href'), link.textContent])).toEqual([
        ['#who-pays', 'Who pays'],
        ['#with-curl', 'With curl'],
        ['#no-fee', 'No fee'],
      ]);
      expect(links[1]?.querySelector('code')?.textContent).toBe('curl');
    }
  });

  it('has no list when two sections are all there is', () => {
    render(markdownPage(renderMarkdown(pageWith(['Who pays', 'No fee']))));

    expect(screen.queryByRole('navigation')).toBeNull();
  });
});
