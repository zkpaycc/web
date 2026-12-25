// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addCopyButtons } from './copy-buttons.ts';

describe('addCopyButtons', () => {
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeEach(() => {
    writeText.mockReset().mockResolvedValue();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    document.body.innerHTML = '<pre><code>npm install <span>@zkpay/sdk</span>\n</code></pre><p>Text</p>';
    addCopyButtons(document);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const button = (): HTMLButtonElement => {
    const found = document.querySelector('button');
    if (found === null) throw new Error('No button');
    return found;
  };

  it('adds one button to each code block', () => {
    expect(document.querySelectorAll('button')).toHaveLength(1);
    expect(button().textContent).toBe('Copy');
  });

  it('copies the code without the final line break, and says so', async () => {
    button().click();

    await vi.waitFor(() => {
      expect(button().textContent).toBe('Copied');
    });
    expect(writeText).toHaveBeenCalledWith('npm install @zkpay/sdk');
  });

  it('says when the browser refuses', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    button().click();

    await vi.waitFor(() => {
      expect(button().textContent).toBe('Press Ctrl+C');
    });
  });
});
