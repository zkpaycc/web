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
  const isIp = IPV4_RE.test(hostname) || hostname.startsWith('[') || hostname.includes(':');
  const isLocalhost = hostname === 'localhost' || hostname.endsWith('.localhost');

  return {
    hostname,
    isPunycode,
    isIp,
    isLocalhost,
    display: isPunycode ? `${hostname} (internationalized domain)` : hostname,
  };
}

export function validateReturnUrl(
  rawUrl: string,
  options: { readonly allowLocalhost?: boolean } = {},
): { readonly ok: true; readonly url: string; readonly domain: DisplayDomainResult } | { readonly ok: false; readonly reason: string } {
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0 || trimmed.startsWith('//')) {
    return { ok: false, reason: 'Invalid URL' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Invalid URL' };
  }

  const afterScheme = trimmed.slice(parsed.protocol.length + 2);
  const authorityEnd = afterScheme.search(/[/?#]/);
  const authority = authorityEnd >= 0 ? afterScheme.slice(0, authorityEnd) : afterScheme;

  if (parsed.username.length > 0 || parsed.password.length > 0 || authority.includes('@')) {
    return { ok: false, reason: 'Credentials in return URL are not allowed' };
  }

  const domain = displayDomain(parsed.href);
  if (domain === null) {
    return { ok: false, reason: 'Only HTTPS return URLs are allowed' };
  }

  if (domain.isIp) {
    return { ok: false, reason: 'IP-literal return URLs are not allowed' };
  }

  if (domain.isLocalhost && options.allowLocalhost !== true) {
    return { ok: false, reason: 'Localhost return URLs are not allowed' };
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
