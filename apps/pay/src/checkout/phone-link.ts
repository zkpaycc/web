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

export function isMobileBrowser(
  userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent,
  maxTouchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints,
): boolean {
  return /Android|iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
}
