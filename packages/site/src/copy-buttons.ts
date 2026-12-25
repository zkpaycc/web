const CONFIRMATION_MS = 2000;

async function copy(block: HTMLPreElement): Promise<string> {
  try {
    await navigator.clipboard.writeText(block.textContent.trimEnd());
    return 'Copied';
  } catch {
    getSelection()?.selectAllChildren(block);
    return 'Text selected';
  }
}

function copyButton(block: HTMLPreElement): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'site-copy';
  button.ariaLive = 'polite';
  button.textContent = 'Copy';
  let reset: ReturnType<typeof setTimeout> | undefined;
  button.addEventListener('click', () => {
    void copy(block).then((result) => {
      clearTimeout(reset);
      button.textContent = result;
      reset = setTimeout(() => {
        button.textContent = 'Copy';
      }, CONFIRMATION_MS);
    });
  });
  return button;
}

/** The buttons are added by script, so nobody without JavaScript sees one that does nothing. */
export function addCopyButtons(root: ParentNode): void {
  for (const block of root.querySelectorAll<HTMLPreElement>('.site-code > pre')) {
    block.after(copyButton(block));
  }
}
