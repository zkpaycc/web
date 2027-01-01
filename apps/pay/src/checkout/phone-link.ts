export function phoneCheckoutUrlFor(
  paymentId: string,
  loc: Pick<Location, 'protocol' | 'origin' | 'pathname'>,
  hosted: boolean,
): string | undefined {
  if (loc.protocol !== 'https:' && loc.protocol !== 'http:') return undefined;
  const origin = loc.origin.toLowerCase();
  const id = paymentId.toLowerCase();
  if (hosted) return `${origin}/p/${id}`;
  return `${origin}${loc.pathname}#/p/${id}`;
}

/** A narrow window on a computer is no phone: whoever pays there can scan a code with one. */
export function isPhone(): boolean {
  return isMobileBrowser() && !window.matchMedia('(min-width: 768px)').matches;
}

export function isMobileBrowser(
  userAgent = navigator.userAgent,
  maxTouchPoints = navigator.maxTouchPoints,
): boolean {
  return /Android|iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
}
