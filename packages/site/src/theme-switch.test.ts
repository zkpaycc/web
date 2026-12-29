// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ThemeButton } from './theme-button.tsx';
import { listenForThemeSwitch } from './theme-switch.ts';

const theme = (): string | undefined => document.documentElement.dataset['theme'];

describe('listenForThemeSwitch', () => {
  beforeAll(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    document.body.innerHTML = renderToStaticMarkup(createElement(ThemeButton));
    listenForThemeSwitch();
  });

  it('follows the system until the reader presses the button, and remembers the choice', () => {
    expect(theme()).toBeUndefined();

    document.querySelector('button')?.click();
    expect(theme()).toBe('light');
    expect(localStorage.getItem('zkpay.theme')).toBe('light');

    document.querySelector('button')?.click();
    expect(theme()).toBe('dark');
  });

  it('draws the next page in the theme that was chosen', () => {
    delete document.documentElement.dataset['theme'];
    listenForThemeSwitch();

    expect(theme()).toBe('dark');
  });
});
