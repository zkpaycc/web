/** A heading above this line, just below the header of a phone, has its section in view. */
const READING_LINE_PX = 100;

/** Scrolls only the list, if it is longer than the window. `scrollIntoView` would move the page as well. */
function showInList(link: Element): void {
  const list = link.closest('[data-slot="menu"], [data-slot="contents"]');
  if (list === null) return;
  const { top, bottom } = link.getBoundingClientRect();
  const frame = list.getBoundingClientRect();
  if (top < frame.top) list.scrollTop -= frame.top - top;
  else if (bottom > frame.bottom) list.scrollTop += bottom - frame.bottom;
}

function markSectionInView(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-slot="section-links"] a')];
  const hasPassed = ({ hash }: HTMLAnchorElement): boolean => {
    const heading = document.getElementById(hash.slice(1));
    return heading !== null && heading.getBoundingClientRect().top < READING_LINE_PX;
  };
  const current = links.findLast(hasPassed)?.hash;
  for (const link of links) {
    if (link.hash !== current) {
      link.removeAttribute('aria-current');
    } else if (!link.hasAttribute('aria-current')) {
      link.setAttribute('aria-current', 'location');
      showInList(link);
    }
  }
}

/** Marks the section that is being read in the list of sections, also in a list that is drawn later. */
export function followSections(): void {
  document.addEventListener('scroll', markSectionInView, { passive: true });
}
