// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { followSections } from './section-in-view.ts';
import { TextPage } from './text-page.tsx';

const SECTIONS = ['fees', 'networks', 'limits'].map((id) => ({ id, title: id }));

/** jsdom has no layout, so the test says how far each heading is from the top of the window. */
function scrollTo(tops: readonly number[]): void {
  SECTIONS.forEach(({ id }, index) => {
    vi.spyOn(screen.getByTestId(id), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, tops[index]));
  });
  document.dispatchEvent(new Event('scroll'));
}

const currentSections = (): (string | null)[] =>
  [...document.querySelectorAll('[aria-current="location"]')].map((link) => link.getAttribute('href'));

describe('followSections', () => {
  beforeAll(followSections);

  afterEach(cleanup);

  it('marks the section whose heading was the last to pass the top, in both lists', () => {
    render(
      <TextPage opening={null} sections={SECTIONS}>
        {SECTIONS.map(({ id }) => (
          <h2 key={id} id={id} data-testid={id} />
        ))}
      </TextPage>,
    );

    scrollTo([500, 900, 1300]);
    expect(currentSections()).toEqual([]);

    scrollTo([-400, 20, 400]);
    expect(currentSections()).toEqual(['#networks', '#networks']);

    scrollTo([10, 420, 800]);
    expect(currentSections()).toEqual(['#fees', '#fees']);
  });

  it('scrolls a long list to the section, and not the page', () => {
    render(
      <TextPage opening={null} sections={SECTIONS}>
        {SECTIONS.map(({ id }) => (
          <h2 key={id} id={id} data-testid={id} />
        ))}
      </TextPage>,
    );
    const list = document.querySelector('[data-slot="contents"]') as HTMLElement;
    const link = list.querySelector('[href="#limits"]') as HTMLElement;
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 200, 300));
    vi.spyOn(link, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 450, 200, 30));

    scrollTo([-900, -400, 20]);

    expect(list.scrollTop).toBe(80);
    expect(document.documentElement.scrollTop).toBe(0);
  });
});
