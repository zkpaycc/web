import { showCopied } from '@zkpay/site/copy-code';

async function readPage(): Promise<string> {
  const { default: copies } = await import('virtual:page-copies');
  const page = copies.find(({ path }) => path === location.pathname);
  if (page === undefined) throw new Error(`There is no copy of ${location.pathname}`);
  return page.markdown;
}

/** Safari lets a page write to the clipboard only during the click, so it gets a promise of the text. */
async function copyPage(): Promise<'Copied' | 'Copy failed'> {
  try {
    const text = readPage().then((markdown) => new Blob([markdown], { type: 'text/plain' }));
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })]);
    return 'Copied';
  } catch {
    return 'Copy failed';
  }
}

export function listenForPageCopies(): void {
  document.addEventListener('click', ({ target }) => {
    const button = target instanceof Element ? target.closest('[data-slot="copy-page"]') : null;
    if (button !== null) void copyPage().then((result) => { showCopied(button, result); });
  });
}
