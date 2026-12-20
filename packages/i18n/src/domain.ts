/**
 * Zero-dependency host normalization and punycode detection for return links (`DS-03`, `PAY-07`, `D-172`).
 * Uses platform `new URL().hostname` rather than shipping a 30 kB Public Suffix List bundle.
 */

export interface DisplayDomainResult {
  readonly hostname: string;
  readonly isPunycode: boolean;
  readonly isIp: boolean;
  readonly isLocalhost: boolean;
  readonly display: string;
}

const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function displayDomain(rawUrl: string): DisplayDomainResult | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  // Strip trailing dot and lowercase; Node/browser URL already converts Unicode hosts to ASCII punycode (`xn--`)
  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (hostname.length === 0) {
    return null;
  }

  const labels = hostname.split('.');
  const isPunycode = labels.some((l) => l.startsWith('xn--'));
  const isIp = IPV4_RE.test(hostname) || hostname.startsWith('[');
  const isLocalhost = hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '127.0.0.1';

  return {
    hostname,
    isPunycode,
    isIp,
    isLocalhost,
    display: isPunycode ? `${hostname} (internationalized domain)` : hostname,
  };
}

/**
 * Validates merchant return URLs (`PAY-07`): only `https:` is accepted in production (plus `http://localhost`
 * when `allowLocalhost` is true). Rejects `javascript:`, `data:`, embedded credentials, and non-HTTP schemes.
 */
export function validateReturnUrl(
  rawUrl: string,
  options: { readonly allowLocalhost?: boolean } = {},
): { readonly ok: true; readonly url: string; readonly domain: DisplayDomainResult } | { readonly ok: false; readonly reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid URL' };
  }

  if (parsed.username.length > 0 || parsed.password.length > 0) {
    return { ok: false, reason: 'Credentials in return URL are not allowed' };
  }

  const domain = displayDomain(parsed.href);
  if (domain === null) {
    return { ok: false, reason: 'Only HTTPS return URLs are allowed' };
  }

  if (parsed.protocol === 'http:') {
    if (options.allowLocalhost === true && domain.isLocalhost) {
      return { ok: true, url: parsed.href, domain };
    }
    return { ok: false, reason: 'Return URL must use HTTPS' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Return URL must use HTTPS' };
  }

  return { ok: true, url: parsed.href, domain };
}
