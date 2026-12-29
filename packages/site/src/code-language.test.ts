// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Language } from './code-block.tsx';
import { rememberLanguage } from './code-language.ts';
import { CodeTabs } from './code-tabs.tsx';

const tabs = (groupName: string, languages: readonly Language[]): string =>
  renderToStaticMarkup(
    createElement(CodeTabs, { groupName, samples: languages.map((language) => ({ language, code: language })) }),
  );

const chosen = (): string[] =>
  [...document.querySelectorAll<HTMLInputElement>('input:checked')].map(({ value }) => value);

describe('rememberLanguage', () => {
  beforeAll(() => {
    vi.stubGlobal('scrollBy', vi.fn());
    rememberLanguage();
  });

  beforeEach(() => {
    document.body.innerHTML = tabs('a', ['sh', 'ts', 'python']) + tabs('b', ['sh', 'ts']) + tabs('c', ['go', 'php']);
  });

  it('changes every sample that has the language, and leaves the others', () => {
    document.querySelector<HTMLInputElement>('input[name="b"][value="ts"]')?.click();

    expect(chosen()).toEqual(['ts', 'ts', 'go']);
    expect(localStorage.getItem('zkpay.code-language')).toBe('ts');
  });
});

describe('rememberLanguage on the next page', () => {
  it('starts with the language that was chosen last', () => {
    localStorage.setItem('zkpay.code-language', 'python');
    document.body.innerHTML = tabs('a', ['sh', 'python']) + tabs('b', ['sh', 'ts']);
    rememberLanguage();

    expect(chosen()).toEqual(['python', 'sh']);
  });
});
