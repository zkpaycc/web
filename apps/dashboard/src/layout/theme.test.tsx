// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeBrowser, openApp } from '../../test/open-app.tsx';
import { FakeApi } from '../../test/fake-api.ts';
import { button, click } from '../../test/page.ts';

describe('the theme', () => {
  const api = new FakeApi('http://localhost:3000');

  afterEach(() => {
    closeBrowser();
    delete document.documentElement.dataset['theme'];
  });

  const chosen = (): string | undefined => document.documentElement.dataset['theme'];

  it('follows the system until somebody picks one', () => {
    openApp(api, '/');

    expect(chosen()).toBeUndefined();
    expect(button('Switch to dark theme')).toBeDefined();
  });

  it('stays the one that was picked when the page is loaded again', () => {
    openApp(api, '/');
    click('Switch to dark theme');
    expect(chosen()).toBe('dark');

    delete document.documentElement.dataset['theme'];
    openApp(api, '/');

    expect(chosen()).toBe('dark');
    click('Switch to light theme');
    expect(chosen()).toBe('light');
  });

  it('can be picked in a browser that blocks storage', () => {
    const blocked = (): never => {
      throw new DOMException('Blocked', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    openApp(api, '/');

    click('Switch to dark theme');

    expect(chosen()).toBe('dark');
  });
});
