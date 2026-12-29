const CONFIRMATION_MS = 2200;

function chosenCode(button: Element): Element {
  const block = button.closest('[data-slot="code-block"]') as Element;
  const languages = [...block.querySelectorAll('input')];
  const chosen = languages.findIndex(({ checked }) => checked);
  return block.querySelectorAll('code').item(Math.max(0, chosen));
}

/** Says how it went. A browser that refuses to copy at least gets the code selected. */
async function copyCode(button: Element): Promise<'Copied' | 'Text selected'> {
  const code = chosenCode(button);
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

const ownLabels = new WeakMap<Element, string>();
const resets = new WeakMap<Element, ReturnType<typeof setTimeout>>();

function showResult(button: Element, result: string): void {
  const label = button.querySelector('span');
  if (label === null) return;
  const ownLabel = ownLabels.get(button) ?? label.textContent;
  ownLabels.set(button, ownLabel);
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

export function onCopyPress(slot: string, copy: (button: Element) => Promise<string>): void {
  document.addEventListener('click', ({ target }) => {
    const button = target instanceof Element ? target.closest(`[data-slot="${slot}"]`) : null;
    if (button === null) return;
    void copy(button).then((result) => {
      showResult(button, result);
    });
  });
}

/** Makes the button of every `CodeBlock` work, also of one that is drawn later. */
export function listenForCopies(): void {
  onCopyPress('copy-code', copyCode);
}
