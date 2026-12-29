import fs from 'node:fs';
import path from 'node:path';
import { decodeId, encodeId } from '@zkpay/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { BASE, SOLANA, mint } from '../test/payments.ts';
import { DEFAULT_PAY_OG_METADATA, buildPaymentOgMetadata, handlePaymentPreviewMiddleware, injectOgTagsIntoHtml } from './og-metadata.ts';

const PAGE = fs.readFileSync(path.resolve(import.meta.dirname, '../index.html'), 'utf8');

function visit(pathname: string, init?: RequestInit, page = new Response(PAGE, { headers: { 'content-type': 'text/html' } })) {
  return handlePaymentPreviewMiddleware({
    request: new Request(`https://pay.zkpay.cc${pathname}`, init),
    next: () => Promise.resolve(page),
  });
}

const contentsOf = (html: string, name: string): readonly string[] =>
  Array.from(html.matchAll(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`, 'g')), ([, content = '']) => content);

let id: string;
beforeAll(async () => {
  ({ id } = await mint());
});

describe('the title of a shared payment link', () => {
  it.each([
    ['a fixed amount', {}, 'Pay 25.00 USDC on Base - zkpay'],
    ['test money', { network: 'eip155:84532', amount: 1_500_000n }, 'Pay 1.50 USDC on Base Sepolia (Testnet) - zkpay'],
    ['any amount', { network: SOLANA, asset: 'SOL', amount: null }, 'Pay SOL on Solana - zkpay'],
    [
      'a token that the registry does not list',
      { asset: { address: '0x1111111111111111111111111111111111111111', decimals: 6 }, amount: 42_000_000n },
      'Pay 42000000 smallest units of Unknown token on Base - zkpay',
    ],
  ])('says what a payment of %s asks for', async (_what, payment, title) => {
    expect(buildPaymentOgMetadata((await mint(payment)).id)).toMatchObject({ title, decoded: true });
  });

  it.each([
    ['an EVM network', BASE, Uint8Array.of(0x89), 2_000_000_000_000_000_000n],
    ['another Solana cluster', SOLANA, new Uint8Array(32).fill(5), 2_000_000_000n],
  ])('counts the coin of %s in its usual units, even if the registry does not list it', async (_network, network, networkRef, amount) => {
    const { fields } = decodeId((await mint({ network, asset: network === BASE ? 'ETH' : 'SOL', amount })).id);

    expect(buildPaymentOgMetadata(encodeId({ ...fields, networkRef })).title).toMatch(/^Pay 2(?:\.00)? /);
  });

  it.each([
    ['damaged', (link: string) => link.slice(0, -4)],
    ['in mixed cases', (link: string) => link.slice(0, -20) + link.slice(-20).toUpperCase()],
  ])('stays general for an id that is %s', (_what, spoil) => {
    expect(buildPaymentOgMetadata(spoil(id))).toEqual(DEFAULT_PAY_OG_METADATA);
  });
});

describe('the page behind a shared payment link', () => {
  it.each([
    ['the link', () => `/p/${id}`],
    ['the link of a printed code', () => `/P/${id.toUpperCase()}`],
  ])('has the title and the preview of the payment for %s, once each', async (_what, pathname) => {
    const response = await visit(pathname());
    const html = await response.text();

    expect(html).toContain('<title>Pay 25.00 USDC on Base - zkpay</title>');
    expect(contentsOf(html, 'og:title')).toEqual(['Pay 25.00 USDC on Base - zkpay']);
    expect(contentsOf(html, 'twitter:title')).toEqual(['Pay 25.00 USDC on Base - zkpay']);
    expect(contentsOf(html, 'description')).toEqual(['Send 25.00 USDC on Base. The money can only go to the recipient.']);
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('cross-origin-opener-policy')).toBe('unsafe-none');
    expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  });

  it('is left as it is on every other path, and for every other kind of file', async () => {
    const explorer = new Response(PAGE, { headers: { 'content-type': 'text/html' } });
    const image = new Response('', { headers: { 'content-type': 'image/png' } });

    expect(await visit(`/x/${id}`, {}, explorer)).toBe(explorer);
    expect(await visit(`/p/${id}`, {}, image)).toBe(image);
  });

  it('has no body for a request that asks for the headers only', async () => {
    expect(await (await visit(`/p/${id}`, { method: 'HEAD' })).text()).toBe('');
  });

  it('cannot be broken out of by a text in its tags', () => {
    const title = '"><script>alert(1)</script>';
    const html = injectOgTagsIntoHtml(PAGE, { ...DEFAULT_PAY_OG_METADATA, title });

    expect(html).not.toContain('<script>alert');
    expect(contentsOf(html, 'og:title')).toEqual(['&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;']);
  });
});
