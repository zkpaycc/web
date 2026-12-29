/** For a link to the page that is already open. Any other link closes the menu by leaving the page. */
export function closeMenu(): void {
  document.getElementById('menu')?.hidePopover();
}

/** On a wide screen the menu is part of the page and its button is hidden, so an open menu has to close. */
export function closeMenuOnWideScreens(): void {
  addEventListener('resize', () => {
    const button = document.querySelector('[data-slot="menu-button"]');
    if (button?.checkVisibility() === false) closeMenu();
  });
}
