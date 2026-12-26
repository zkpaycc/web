const CONFIRMATION_MS = 2200;

/** Says how it went. A browser that refuses to copy at least gets the code selected. */
async function copy(code: Element): Promise<'Copied' | 'Text selected'> {
  try {
    await navigator.clipboard.writeText(code.textContent.trimEnd());
    return 'Copied';
  } catch {
    getSelection()?.selectAllChildren(code);
    return 'Text selected';
  }
}

function announce(message: string): void {
  const region = document.querySelector('[data-slot="live-region"]');
  if (region) region.textContent = message;
}

/** Makes the button of every `CodeBlock` work, also of one that is drawn later. */
export function listenForCopies(): void {
  const resets = new WeakMap<Element, ReturnType<typeof setTimeout>>();

  document.addEventListener('click', ({ target }) => {
    const button = target instanceof Element ? target.closest<HTMLElement>('[data-slot="copy-code"]') : null;
    const label = button?.querySelector('span');
    const code = button?.closest('[data-slot="code-block"]')?.querySelector('code');
    if (!button || !label || !code) return;

    void copy(code).then((result) => {
      clearTimeout(resets.get(button));
      announce(result);
      label.textContent = result;
      button.toggleAttribute('data-copied', result === 'Copied');
      resets.set(
        button,
        setTimeout(() => {
          announce('');
          label.textContent = 'Copy';
          button.removeAttribute('data-copied');
        }, CONFIRMATION_MS),
      );
    });
  });
}
