import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SHARE_HEIGHT, SHARE_PICTURE, SHARE_WIDTH } from '../packages/site/src/share-picture.ts';
import { ICONS_DIR, brandIcons } from './brand-icons.ts';
import { faviconSvg, homeScreenSvg, shareSvg } from './icon-drawings.ts';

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

describe('committed icons', () => {
  it.each([
    ['favicon.svg', faviconSvg()],
    ['home-screen.svg', homeScreenSvg()],
    ['share.svg', shareSvg()],
  ])('%s is the mark as it is drawn now (if not, run pnpm icons)', (file, drawing) => {
    expect(fs.readFileSync(path.join(ICONS_DIR, file), 'utf8')).toBe(drawing);
  });

  it('has a share picture of the size that the pages promise', () => {
    expect(pngSize(fs.readFileSync(SHARE_PICTURE))).toEqual([SHARE_WIDTH, SHARE_HEIGHT]);
  });
});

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
});
