import { assertAllowedBrowseUrl } from './allowlist.ts';
import { VERIFIED_WALLET_BROWSE_LINKS } from './verified.ts';

export type WalletLinkStatus = 'verified' | 'unverified' | 'broken';

export type WalletLinkFamily = 'eip155' | 'solana' | 'sui' | (string & {});

export interface WalletBrowseEntry {
  readonly id: string;
  readonly name: string;
  readonly family: WalletLinkFamily;
  readonly chains?: readonly string[];
  readonly host: string;
  readonly template: string;
  readonly status: WalletLinkStatus;
  readonly testedAt?: string;
  readonly record?: string;
}

export interface ResolvedWalletLink {
  readonly id: string;
  readonly name: string;
  readonly href: string;
  readonly testedAt: string;
}

export interface PageLinkContext {
  readonly pageUrl: string;
  readonly pageOrigin: string;
}

// eslint-disable-next-line no-control-regex -- intentionally rejects ASCII control characters in URLs
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const PLACEHOLDER_TOKEN = /\{([^}]+)\}/g;
const ALLOWED_PLACEHOLDERS: ReadonlySet<string> = new Set([
  'pageUrl',
  'pageUrlRaw',
  'pageOrigin',
  'pageUrlNoScheme',
]);

interface CanonicalPageTarget {
  readonly url: string;
  readonly origin: string;
  readonly urlWithoutScheme: string;
}

function canonicalizePageTarget({ pageUrl, pageOrigin }: PageLinkContext): CanonicalPageTarget | null {
  if (CONTROL_CHARS.test(pageUrl) || CONTROL_CHARS.test(pageOrigin)) return null;
  if (/(?:^|\/)\.\.(?:\/|$|#|\?)/.test(pageUrl)) return null;
  let parsedPage: URL;
  let parsedOrigin: URL;
  try {
    parsedPage = new URL(pageUrl);
    parsedOrigin = new URL(pageOrigin);
  } catch {
    return null;
  }
  if (parsedPage.protocol !== 'https:' || parsedOrigin.protocol !== 'https:') return null;
  if (parsedPage.username !== '' || parsedPage.password !== '') return null;
  if (parsedOrigin.username !== '' || parsedOrigin.password !== '') return null;
  if (parsedPage.origin !== parsedOrigin.origin) return null;

  if (parsedPage.hash.startsWith('#/')) {
    const [routePath = ''] = parsedPage.hash.split('?');
    parsedPage.search = '';
    parsedPage.hash = routePath;
  } else {
    parsedPage.hash = '';
  }

  const url = parsedPage.toString();
  const urlWithoutScheme = url.slice('https://'.length);
  if (urlWithoutScheme.includes('@') || /(?:^|\/)\.\.(?:\/|$|#|\?)/.test(urlWithoutScheme)) {
    return null;
  }
  return { url, origin: parsedPage.origin, urlWithoutScheme };
}

export function fillBrowseTemplate(entry: WalletBrowseEntry, context: PageLinkContext): string | null {
  const target = canonicalizePageTarget(context);
  if (target === null) return null;
  for (const match of entry.template.matchAll(PLACEHOLDER_TOKEN)) {
    const token = match[1] ?? '';
    if (!ALLOWED_PLACEHOLDERS.has(token)) return null;
  }
  const filled = entry.template
    .replaceAll('{pageUrl}', encodeURIComponent(target.url))
    .replaceAll('{pageUrlRaw}', target.url)
    .replaceAll('{pageOrigin}', encodeURIComponent(target.origin))
    .replaceAll('{pageUrlNoScheme}', target.urlWithoutScheme);
  try {
    return assertAllowedBrowseUrl(filled, entry.host);
  } catch {
    return null;
  }
}

export function walletLinks({
  family,
  caip2,
  preferredId,
  pageUrl,
  pageOrigin,
  entries = VERIFIED_WALLET_BROWSE_LINKS,
}: {
  readonly family: WalletLinkFamily;
  readonly caip2?: string | undefined;
  readonly preferredId?: string | null | undefined;
  readonly pageUrl: string;
  readonly pageOrigin: string;
  readonly entries?: readonly WalletBrowseEntry[];
}): readonly ResolvedWalletLink[] {
  const resolved: ResolvedWalletLink[] = [];
  for (const entry of entries) {
    if (entry.family !== family) continue;
    if (entry.chains !== undefined && (caip2 === undefined || !entry.chains.includes(caip2))) continue;
    if (entry.status !== 'verified') continue;
    if (entry.testedAt === undefined || entry.testedAt === '') continue;
    const href = fillBrowseTemplate(entry, { pageUrl, pageOrigin });
    if (href === null) continue;
    resolved.push({
      id: entry.id,
      name: entry.name,
      href,
      testedAt: entry.testedAt,
    });
  }
  if (preferredId !== undefined && preferredId !== null && preferredId !== '') {
    const index = resolved.findIndex((link) => link.id === preferredId);
    if (index > 0) {
      const [picked] = resolved.splice(index, 1);
      if (picked !== undefined) resolved.unshift(picked);
    }
  }
  return Object.freeze(resolved);
}
