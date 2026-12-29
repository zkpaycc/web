const loadSearch = () => import('./mount-search.tsx');

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.matches('input:not([type="radio"]), textarea, select, [contenteditable]');
}

function isShortcut({ key, metaKey, ctrlKey, altKey, target }: KeyboardEvent): boolean {
  if (key.toLowerCase() === 'k') return (metaKey || ctrlKey) && !altKey;
  return key === '/' && !metaKey && !ctrlKey && !altKey && !isTyping(target);
}

/** Opens the search from its button, with `/` and with Cmd+K or Ctrl+K. Its code loads when somebody reaches for it. */
export function listenForSearch(): void {
  const button = document.querySelector<HTMLElement>('[data-slot="search-button"]');
  const open = (): void => {
    if (document.querySelector('[role="dialog"]') !== null) return;
    void loadSearch().then(({ openSearch }) => {
      openSearch(button);
    });
  };
  button?.addEventListener('click', open);
  button?.addEventListener('pointerenter', () => void loadSearch(), { once: true });
  document.addEventListener('keydown', (event) => {
    if (!isShortcut(event)) return;
    event.preventDefault();
    open();
  });
}
