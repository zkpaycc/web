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

/** Of several languages, the code of the chosen one. */
function shownCode(block: Element | null): Element | null | undefined {
  const inputs = [...(block?.querySelectorAll('input') ?? [])];
  const chosen = Math.max(0, inputs.findIndex(({ checked }) => checked));
  return block?.querySelectorAll('code').item(chosen);
}

const labels = new WeakMap<Element, string>();
const resets = new WeakMap<Element, ReturnType<typeof setTimeout>>();

/** Says on the button how it went, and to a screen reader, until the button has its own label back. */
export function showCopied(button: Element, result: string): void {
  const label = button.querySelector('span');
  if (label === null) return;
  const ownLabel = labels.get(button) ?? label.textContent;
  labels.set(button, ownLabel);
  clearTimeout(resets.get(button));
  announce(result);
  label.textContent = result;
  button.toggleAttribute('data-copied', result === 'Copied');
  resets.set(
    button,
    setTimeout(() => {
      announce('');
      label.textContent = ownLabel;
      button.removeAttribute('data-copied');
    }, CONFIRMATION_MS),
  );
}

/** Makes the button of every `CodeBlock` work, also of one that is drawn later. */
export function listenForCopies(): void {
  document.addEventListener('click', ({ target }) => {
    const button = target instanceof Element ? target.closest('[data-slot="copy-code"]') : null;
    const code = shownCode(button?.closest('[data-slot="code-block"]') ?? null);
    if (button === null || !code) return;
    void copy(code).then((result) => {
      showCopied(button, result);
    });
  });
}
