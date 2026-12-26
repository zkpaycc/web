/** A heading above this line, just below the header of a phone, has its section in view. */
const READING_LINE_PX = 100;

function markSectionInView(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-slot="section-links"] a')];
  const hasPassed = ({ hash }: HTMLAnchorElement): boolean => {
    const heading = document.getElementById(hash.slice(1));
    return heading !== null && heading.getBoundingClientRect().top < READING_LINE_PX;
  };
  const current = links.findLast(hasPassed)?.hash;
  for (const link of links) {
    if (link.hash === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

/** Marks the section that is being read in the list of sections, also in a list that is drawn later. */
export function followSections(): void {
  document.addEventListener('scroll', markSectionInView, { passive: true });
}
