import { decodeId, toCaip19, toCaip2 } from '@zkpay/core';
import { formatExactDecimal } from '@zkpay/i18n';
import { SUI_NETWORK_REF_MAP, createRegistryClient, getSnapshot } from '@zkpay/registry';

export interface PaymentOgMetadata {
  readonly title: string;
  readonly description: string;
  readonly siteName: 'zkpay';
  readonly type: 'website';
  readonly twitterCard: 'summary';
  readonly decoded: boolean;
}

export const DEFAULT_PAY_OG_METADATA: PaymentOgMetadata = {
  title: 'zkpay — Payment Checkout & Explorer',
  description:
    'Self-verifying non-custodial crypto payment checkout and read-only explorer. Verify the payment address locally in your browser.',
  siteName: 'zkpay',
  type: 'website',
  twitterCard: 'summary',
  decoded: false,
};

const OG_REGISTRY = createRegistryClient(getSnapshot());

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function normalizePrintedId(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  const hasUpper = /[A-Z]/.test(trimmed);
  const hasLower = /[a-z]/.test(trimmed);
  return hasUpper && !hasLower ? trimmed.toLowerCase() : trimmed;
}

/**
 * Decodes a v2 payment ID locally and builds generic, privacy-preserving Open Graph / Twitter
 * Card metadata (amount, asset, network only — never merchant name/logo or third-party origins).
 */
export function buildPaymentOgMetadata(rawId: string): PaymentOgMetadata {
  const normalized = normalizePrintedId(rawId);
  if (normalized.length === 0) return DEFAULT_PAY_OG_METADATA;

  let decoded;
  try {
    decoded = decodeId(normalized);
  } catch {
    return DEFAULT_PAY_OG_METADATA;
  }

  const family = decoded.familyName ?? `family-${String(decoded.fields.family)}`;
  const network = OG_REGISTRY.getNetworkByRef(family, decoded.fields.networkRef);
  const caip2 =
    network?.caip2 ??
    toCaip2(decoded.fields.family, decoded.fields.networkRef, SUI_NETWORK_REF_MAP) ??
    family;
  const networkName = network?.name ?? caip2;

  const assetBytes = decoded.terms.asset;
  const caip19 =
    toCaip19(decoded.fields.family, decoded.fields.networkRef, assetBytes, SUI_NETWORK_REF_MAP) ??
    (assetBytes === undefined ? `${caip2}/native` : undefined);
  const registryAsset = caip19 !== undefined ? OG_REGISTRY.getAsset(caip19) : undefined;

  const isCustomToken = assetBytes !== undefined && registryAsset === undefined;
  const decimals =
    registryAsset?.decimals ?? (assetBytes === undefined ? (family === 'eip155' ? 18 : 9) : 0);
  const assetLabel =
    registryAsset?.symbol ?? (isCustomToken ? 'Unknown token' : 'native coin');

  const amountPart =
    decoded.terms.amount !== undefined
      ? isCustomToken
        ? `${decoded.terms.amount.toString(10)} base units of ${assetLabel}`
        : `${formatExactDecimal(decoded.terms.amount, decimals, Math.min(2, decimals))} ${assetLabel}`
      : assetLabel;

  const testnetTag = network?.testnet === true ? ' (Testnet)' : '';
  const title = `Pay ${amountPart} on ${networkName}${testnetTag} — zkpay`;
  const description = `Send ${amountPart} on ${networkName}${testnetTag} via an immutable zkpay payment contract. Verify the payment address locally in your browser.`;

  return {
    title,
    description,
    siteName: 'zkpay',
    type: 'website',
    twitterCard: 'summary',
    decoded: true,
  };
}

function replaceOrInsertMeta(
  html: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string,
): string {
  const escaped = escapeHtmlAttr(content);
  const pattern = new RegExp(
    `<meta\\s+[^>]*${attrName}="${attrValue}"[^>]*\\/?>`,
    'i',
  );
  const replacement = `<meta ${attrName}="${attrValue}" content="${escaped}" />`;
  if (pattern.test(html)) {
    return html.replace(pattern, replacement);
  }
  return html.replace(/<\/head>/i, `    ${replacement}\n  </head>`);
}

export function injectOgTagsIntoHtml(html: string, og: PaymentOgMetadata): string {
  const escapedTitle = escapeHtmlAttr(og.title);
  let out = /<title>[\s\S]*?<\/title>/i.test(html)
    ? html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapedTitle}</title>`)
    : html.replace(/<\/head>/i, `    <title>${escapedTitle}</title>\n  </head>`);

  out = replaceOrInsertMeta(out, 'name', 'description', og.description);
  out = replaceOrInsertMeta(out, 'property', 'og:type', og.type);
  out = replaceOrInsertMeta(out, 'property', 'og:site_name', og.siteName);
  out = replaceOrInsertMeta(out, 'property', 'og:title', og.title);
  out = replaceOrInsertMeta(out, 'property', 'og:description', og.description);
  out = replaceOrInsertMeta(out, 'name', 'twitter:card', og.twitterCard);
  out = replaceOrInsertMeta(out, 'name', 'twitter:title', og.title);
  out = replaceOrInsertMeta(out, 'name', 'twitter:description', og.description);
  return out;
}

export interface PagesMiddlewareContext {
  readonly request: Request;
  readonly next: (input?: Request | string) => Promise<Response>;
}

export const PREVIEW_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'none'; connect-src 'self' https: wss:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests",
  'strict-transport-security': 'max-age=63072000; includeSubDomains; preload',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin-allow-popups',
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy':
    'accelerometer=(), autoplay=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), serial=(), usb=()',
  'cache-control': 'public, max-age=300',
};

const PAY_PATH_RE = /^\/[pP]\/([^/]+)\/?$/;

export async function handlePaymentPreviewMiddleware(
  context: PagesMiddlewareContext,
): Promise<Response> {
  const { request } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return context.next();
  }

  const url = new URL(request.url);
  const match = PAY_PATH_RE.exec(url.pathname);
  if (match === null || match[1] === undefined) {
    return context.next();
  }

  const response = await context.next();
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('text/html')) {
    return response;
  }

  let decodedParam: string;
  try {
    decodedParam = decodeURIComponent(match[1]);
  } catch {
    decodedParam = match[1];
  }

  const baseHtml = await response.text();
  const og = buildPaymentOgMetadata(decodedParam);
  const html = injectOgTagsIntoHtml(baseHtml, og);

  return new Response(request.method === 'HEAD' ? null : html, {
    status: response.status,
    headers: PREVIEW_SECURITY_HEADERS,
  });
}
