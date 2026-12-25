// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addCopyButtons } from './copy-buttons.ts';

describe('addCopyButtons', () => {
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeEach(() => {
    writeText.mockReset().mockResolvedValue();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    document.body.innerHTML =
      '<div class="site-code"><pre><code>npm install <span>@zkpay/sdk</span>\n</code></pre></div><p>Text</p>' +
      '<div class="site-code"><pre><code>curl\n</code></pre></div>';
    addCopyButtons(document);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const button = (): HTMLButtonElement => {
    const found = document.querySelector('button');
    if (found === null) throw new Error('No button');
    return found;
  };

  it('adds one button to each code block', () => {
    const buttons = [...document.querySelectorAll('button')];

    expect(buttons.map(({ textContent, previousSibling }) => [previousSibling?.textContent, textContent])).toEqual([
      ['npm install @zkpay/sdk\n', 'Copy'],
      ['curl\n', 'Copy'],
    ]);
  });

  it('copies the code without the final line break, and says so', async () => {
    button().click();

    await vi.waitFor(() => {
      expect(button().textContent).toBe('Copied');
    });
    expect(writeText).toHaveBeenCalledWith('npm install @zkpay/sdk');
  });

  it('says so for two seconds after the last of several clicks', async () => {
    vi.useFakeTimers();
    button().click();
    await vi.advanceTimersByTimeAsync(1500);
    button().click();
    await vi.advanceTimersByTimeAsync(1500);
    expect(button().textContent).toBe('Copied');

    await vi.advanceTimersByTimeAsync(500);
    expect(button().textContent).toBe('Copy');
  });

  it.each([
    ['refuses to copy it', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } }],
    ['has no clipboard', {}],
  ])('selects the code when the browser %s', async (_reason, navigator) => {
    vi.stubGlobal('navigator', navigator);
    button().click();

    await vi.waitFor(() => {
      expect(button().textContent).toBe('Text selected');
    });
    expect(getSelection()?.toString()).toBe('npm install @zkpay/sdk\n');
  });
});
