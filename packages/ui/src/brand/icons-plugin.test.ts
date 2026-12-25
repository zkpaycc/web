import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { brandIcons } from './icons-plugin.ts';
import { faviconSvg } from './mark.ts';

const PNG_SIGNATURE = '89504e470d0a1a0a';

function pngSize(png: Buffer): [width: number, height: number] {
  expect(png.subarray(0, 8).toString('hex')).toBe(PNG_SIGNATURE);
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

function icoImages(ico: Buffer): Buffer[] {
  return Array.from({ length: ico.readUInt16LE(4) }, (_, index) => {
    const entry = 6 + index * 16;
    const offset = ico.readUInt32LE(entry + 12);
    return ico.subarray(offset, offset + ico.readUInt32LE(entry + 8));
  });
}

describe('brandIcons', () => {
  let site: string;
  let html: string;
  const read = (file: string): Buffer => fs.readFileSync(path.join(site, 'dist', file));

  beforeAll(async () => {
    site = fs.mkdtempSync(path.join(os.tmpdir(), 'zkpay-icons-'));
    fs.writeFileSync(path.join(site, 'index.html'), '<!doctype html><head></head><body></body>');
    await build({
      root: site,
      configFile: false,
      logLevel: 'silent',
      plugins: [brandIcons({ name: 'zkpay docs' })],
    });
    html = read('index.html').toString();
  });

  afterAll(() => {
    fs.rmSync(site, { recursive: true, force: true });
  });

  it('ships every file that the page links to', () => {
    const links = [...html.matchAll(/<link [^>]*href="\/([^"]+)"/g)].map((match) => match[1] ?? '');

    expect(links).toEqual([
      'favicon.ico',
      'favicon.svg',
      'apple-touch-icon.png',
      'site.webmanifest',
    ]);
    for (const file of links) expect(read(file).byteLength).toBeGreaterThan(0);
  });

  it('draws the favicon from the mark, without a style that our CSP would block', () => {
    expect(read('favicon.svg').toString()).toBe(faviconSvg());
    expect(faviconSvg()).not.toContain('style');
  });

  it('has the sizes that browsers, phones and search engines ask for', () => {
    expect(icoImages(read('favicon.ico')).map(pngSize)).toEqual([
      [16, 16],
      [32, 32],
      [48, 48],
    ]);
    expect(pngSize(read('apple-touch-icon.png'))).toEqual([180, 180]);
  });

  it('lists icons of the promised size in the manifest, under the name of the site', () => {
    const manifest = JSON.parse(read('site.webmanifest').toString()) as {
      name: string;
      icons: { src: string; sizes: string; purpose: string }[];
    };

    expect(manifest.name).toBe('zkpay docs');
    expect(manifest.icons.map(({ sizes, purpose }) => `${sizes} ${purpose}`)).toEqual([
      '192x192 any',
      '512x512 any',
      '512x512 maskable',
    ]);
    for (const icon of manifest.icons) {
      expect(pngSize(read(icon.src.slice(1))).join('x')).toBe(icon.sizes);
    }
  });

  it('gives the browser bar the page background of each theme', () => {
    expect(html).toContain('content="#f6f8fa" media="(prefers-color-scheme: light)"');
    expect(html).toContain('content="#090b10" media="(prefers-color-scheme: dark)"');
  });
});
