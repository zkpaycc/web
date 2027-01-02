import { validateReturnUrl as isValidCoreReturnUrl } from '@zkpay/core';

export interface DisplayDomainResult {
  /** In ASCII, so that a lookalike of a known name shows as `xn--...`. */
  readonly hostname: string;
  readonly isPunycode: boolean;
  readonly isIp: boolean;
  readonly isLocalhost: boolean;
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

  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (hostname.length === 0) {
    return null;
  }

  const labels = hostname.split('.');
  const isPunycode = labels.some((l) => l.startsWith('xn--'));
  const isIp = IPV4_RE.test(hostname) || hostname.startsWith('[') || hostname.includes(':');
  const isLocalhost =
    hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '127.0.0.1';

  return {
    hostname,
    isPunycode,
    isIp,
    isLocalhost,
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

  if (domain.isIp && !(options.allowLocalhost === true && domain.isLocalhost)) {
    return { ok: false, reason: 'IP-literal return URLs are not allowed' };
  }

  if (domain.isLocalhost && options.allowLocalhost !== true) {
    return { ok: false, reason: 'Localhost return URLs are not allowed' };
  }

  if (parsed.protocol === 'http:') {
    if (options.allowLocalhost === true && domain.isLocalhost) {
      if (!isValidCoreReturnUrl(trimmed, options)) {
    return { ok: false, reason: 'IP-literal return URLs are not allowed' };
  }

  return { ok: true, url: parsed.href, domain };
    }
    return { ok: false, reason: 'Return URL must use HTTPS' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Return URL must use HTTPS' };
  }

  if (!isValidCoreReturnUrl(trimmed, options)) {
    return { ok: false, reason: 'IP-literal return URLs are not allowed' };
  }

  return { ok: true, url: parsed.href, domain };
}
