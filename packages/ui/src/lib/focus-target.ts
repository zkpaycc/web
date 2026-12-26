/**
 * Moves the focus to a part of the page that a keyboard doesn't stop at, without scrolling to it. A part that has
 * left the page in the meantime doesn't get it.
 */
export function focusTarget(target: HTMLElement | null): void {
  if (target === null) return;
  if (!target.hasAttribute('tabindex')) {
    target.tabIndex = -1;
    target.addEventListener(
      'blur',
      () => {
        target.removeAttribute('tabindex');
      },
      { once: true },
    );
  }
  target.focus({ preventScroll: true });
}
