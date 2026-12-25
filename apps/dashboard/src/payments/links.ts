/** What a customer opens to pay. */
export function checkoutLink(payHost: string, id: string): string {
  return `https://${payHost}/p/${id}`;
}

/** The same link in capitals, which makes a QR code with larger dots. */
export function checkoutLinkForQr(payHost: string, id: string): string {
  return checkoutLink(payHost, id).toUpperCase();
}

export function recordLink(payHost: string, id: string): string {
  return `https://${payHost}/x/${id}`;
}

export function forwardLink(payHost: string, id: string): string {
  return `${recordLink(payHost, id)}#area=forward`;
}
