const CONFIRMATION_MS = 2000;

function copyButton(block: HTMLPreElement): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'site-copy';
  button.textContent = 'Copy';
  button.addEventListener('click', () => {
    const show = (label: string): void => {
      button.textContent = label;
      setTimeout(() => {
        button.textContent = 'Copy';
      }, CONFIRMATION_MS);
    };
    navigator.clipboard.writeText(block.textContent.trimEnd()).then(
      () => {
        show('Copied');
      },
      () => {
        show('Press Ctrl+C');
      },
    );
  });
  return button;
}

/** The buttons are added by script, so nobody without JavaScript sees one that does nothing. */
export function addCopyButtons(root: ParentNode): void {
  for (const block of root.querySelectorAll('pre')) {
    const frame = document.createElement('div');
    frame.className = 'site-code';
    block.replaceWith(frame);
    frame.append(block, copyButton(block));
  }
}
