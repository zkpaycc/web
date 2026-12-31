export const ALLOWED_LINK_SCHEMES: ReadonlySet<string> = new Set([
  'ethereum:',
  'solana:',
  'sui:',
]);

export const ALLOWED_BROWSE_HOSTS: ReadonlySet<string> = new Set([
  'link.metamask.io',
  'go.cb-w.com',
  'phantom.com',
  'solflare.com',
  'my.slush.app',
  'link.trustwallet.com',
]);

// eslint-disable-next-line no-control-regex -- intentionally rejects ASCII control characters in URLs
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export function isAllowedPaymentScheme(rawUrl: string): boolean {
  if (CONTROL_CHARS.test(rawUrl)) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  return ALLOWED_LINK_SCHEMES.has(parsed.protocol);
}

export function assertAllowedBrowseUrl(rawUrl: string, expectedHost?: string): string {
  if (CONTROL_CHARS.test(rawUrl)) {
    throw new RangeError('Browse URL contains control characters');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new RangeError('Browse URL is not a valid URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new RangeError('Browse URL must use https:');
  }
  if (parsed.username !== '' || parsed.password !== '') {
    throw new RangeError('Browse URL must not include credentials');
  }
  if (parsed.port !== '') {
    throw new RangeError('Browse URL must not specify a port');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_BROWSE_HOSTS.has(hostname)) {
    throw new RangeError(`Browse URL host "${hostname}" is not allowlisted`);
  }
  if (expectedHost !== undefined && hostname !== expectedHost.toLowerCase()) {
    throw new RangeError(`Browse URL host "${hostname}" does not match "${expectedHost}"`);
  }
  return parsed.toString();
}
