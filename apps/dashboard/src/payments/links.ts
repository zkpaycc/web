function payScheme(payHost: string): 'http' | 'https' {
  const host = payHost.toLowerCase();
  return host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https';
}

export function checkoutLink(payHost: string, id: string): string {
  return `${payScheme(payHost)}://${payHost}/p/${id}`;
}

/** The same link in capitals, which makes a QR code with larger dots. */
export function checkoutLinkForQr(payHost: string, id: string): string {
  return checkoutLink(payHost, id).toUpperCase();
}

export function recordLink(payHost: string, id: string): string {
  return `${payScheme(payHost)}://${payHost}/x/${id}`;
}

export function forwardLink(payHost: string, id: string): string {
  return `${recordLink(payHost, id)}#area=forward`;
}
