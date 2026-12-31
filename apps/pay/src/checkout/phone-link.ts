export function phoneCheckoutUrlFor(
  paymentId: string,
  loc: Pick<Location, 'protocol' | 'origin' | 'pathname'>,
  hosted: boolean,
): string | undefined {
  if (loc.protocol !== 'https:' && loc.protocol !== 'http:') return undefined;
  if (hosted) return `${loc.origin.toUpperCase()}/P/${paymentId.toUpperCase()}`;
  return `${loc.origin}${loc.pathname}#/p/${paymentId}`;
}

export function isMobileBrowser(
  userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent,
): boolean {
  return /Android|iPhone|iPad|iPod/i.test(userAgent);
}
