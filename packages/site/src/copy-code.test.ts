// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { CodeBlock } from './code-block.tsx';
import { CodeTabs } from './code-tabs.tsx';
import { listenForCopies } from './copy-code.ts';

const blockOf = (code: string): string => renderToStaticMarkup(createElement(CodeBlock, { language: 'sh', children: code }));

describe('listenForCopies', () => {
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeAll(listenForCopies);

  beforeEach(() => {
    writeText.mockReset().mockResolvedValue();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    document.body.innerHTML = `${blockOf('npm install "@zkpay/sdk"')}<p data-slot="live-region"></p>${blockOf('curl')}`;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const buttons = (): HTMLButtonElement[] => [...document.querySelectorAll('button')];
  const press = (index: number): void => {
    buttons()[index]?.click();
  };
  const labels = (): string[] => buttons().map(({ textContent }) => textContent);
  const spoken = (): string | undefined => document.querySelector('[data-slot="live-region"]')?.textContent;

  it('copies the code of the pressed button without its last line break, and says so', async () => {
    press(0);

    await vi.waitFor(() => {
      expect(labels()).toEqual(['Copied', 'Copy']);
    });
    expect(writeText).toHaveBeenCalledExactlyOnceWith('npm install "@zkpay/sdk"');
    expect(spoken()).toBe('Copied');
  });

  it('works in a block that is drawn later', async () => {
    document.body.insertAdjacentHTML('beforeend', blockOf('pnpm add'));
    press(2);

    await vi.waitFor(() => {
      expect(writeText).toHaveBeenCalledExactlyOnceWith('pnpm add');
    });
  });

  it('copies the language that is shown', async () => {
    const samples = [
      { language: 'sh', code: 'curl x' },
      { language: 'ts', code: 'await x();' },
    ] as const;
    document.body.innerHTML = renderToStaticMarkup(createElement(CodeTabs, { groupName: 'a', samples }));
    document.querySelector<HTMLInputElement>('input[value="ts"]')?.click();
    press(0);

    await vi.waitFor(() => {
      expect(writeText).toHaveBeenCalledExactlyOnceWith('await x();');
    });
  });

  it('says so until two seconds after the last of several presses', async () => {
    vi.useFakeTimers();
    press(0);
    await vi.advanceTimersByTimeAsync(1500);
    press(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(labels()[0]).toBe('Copied');

    await vi.advanceTimersByTimeAsync(300);
    expect(labels()[0]).toBe('Copy');
    expect(spoken()).toBe('');
  });

  it.each([
    ['refuses to copy it', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } }],
    ['has no clipboard', {}],
  ])('selects the code when the browser %s', async (_reason, navigator) => {
    vi.stubGlobal('navigator', navigator);
    press(0);

    await vi.waitFor(() => {
      expect(labels()[0]).toBe('Text selected');
    });
    expect(getSelection()?.toString()).toBe('npm install "@zkpay/sdk"\n');
    expect(spoken()).toBe('Text selected');
  });
});
